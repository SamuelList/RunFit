/**
 * Solar Astronomy Module
 *
 * Provides:
 * - Accurate sunrise, sunset, civil dawn (-6°), and civil dusk (-6°) UTC timestamps
 * - Solar zenith angle & cosine(zenith) for Liljegren (2008) WBGT direct/diffuse radiation modeling
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const degToRad = (deg: number) => (deg * Math.PI) / 180;
const radToDeg = (rad: number) => (rad * 180) / Math.PI;

const wrap360 = (x: number) => {
  const w = x % 360;
  return w < 0 ? w + 360 : w;
};

function julianDay(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return (
    Math.floor(365.25 * (y + 4716)) +
    Math.floor(30.6001 * (m + 1)) +
    day +
    B -
    1524.5
  );
}

function sunGeometry(T: number): { declination: number; equationOfTimeMinutes: number } {
  const M = wrap360(357.52911 + T * (35999.05029 - 0.0001537 * T));
  const C =
    (1.914602 - T * (0.004817 + 0.000014 * T)) * Math.sin(degToRad(M)) +
    (0.019993 - 0.000101 * T) * Math.sin(degToRad(2 * M)) +
    0.000289 * Math.sin(degToRad(3 * M));
  const lambda = wrap360(280.46646 + T * (36000.76983 + 0.0003032 * T) + C);
  const omega = 125.04 - 1934.136 * T;
  const lambdaApp = lambda - 0.00569 - 0.00478 * Math.sin(degToRad(omega));
  const U = T / 100;
  const eps0 =
    23 +
    (26 + (21.448 - U * (46.815 + U * (0.00059 - 0.001813 * U))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(degToRad(omega));
  const sinDelta = Math.sin(degToRad(eps)) * Math.sin(degToRad(lambdaApp));
  const delta = radToDeg(Math.asin(sinDelta));

  const y = Math.tan(degToRad(eps / 2)) ** 2;
  const L0 = wrap360(280.46646 + T * (36000.76983 + 0.0003032 * T));
  const E =
    4 *
    radToDeg(
      y * Math.sin(degToRad(2 * L0)) -
        2 * 0.016708634 * Math.sin(degToRad(M)) +
        4 * 0.016708634 * y * Math.sin(degToRad(M)) * Math.cos(degToRad(2 * L0)) -
        0.5 * y * y * Math.sin(degToRad(4 * L0)) -
        1.25 * 0.016708634 ** 2 * Math.sin(degToRad(2 * M))
    );

  return { declination: delta, equationOfTimeMinutes: E };
}

/**
 * Compute solar zenith angle in degrees (0° = overhead, 90° = horizon, >90° = night)
 * and cos(zenith) for a given latitude, longitude, and UTC epoch ms.
 */
export function computeSolarZenith(
  latitude: number,
  longitude: number,
  epochMs: number
): { zenithDeg: number; cosZenith: number; elevationDeg: number } {
  const date = new Date(epochMs);
  const jd = epochMs / 86400000 + 2440587.5;
  const T = (jd - 2451545.0) / 36525.0;
  const { declination, equationOfTimeMinutes } = sunGeometry(T);

  const utcMinutes =
    date.getUTCHours() * 60 +
    date.getUTCMinutes() +
    date.getUTCSeconds() / 60;

  // True solar time in minutes
  const trueSolarTime = ((utcMinutes + equationOfTimeMinutes + 4 * longitude) % 1440 + 1440) % 1440;
  const hourAngleDeg = trueSolarTime / 4 - 180;

  const latRad = degToRad(latitude);
  const decRad = degToRad(declination);
  const haRad = degToRad(hourAngleDeg);

  const cosZenith = Math.max(
    -1,
    Math.min(
      1,
      Math.sin(latRad) * Math.sin(decRad) +
        Math.cos(latRad) * Math.cos(decRad) * Math.cos(haRad)
    )
  );
  const zenithDeg = radToDeg(Math.acos(cosZenith));
  return {
    zenithDeg,
    cosZenith,
    elevationDeg: 90 - zenithDeg,
  };
}

function hourAngle(latDeg: number, declinationDeg: number, altitudeDeg: number) {
  const lat = degToRad(latDeg);
  const dec = degToRad(declinationDeg);
  const h0 = degToRad(altitudeDeg);
  const cosH =
    (Math.sin(h0) - Math.sin(lat) * Math.sin(dec)) /
    (Math.cos(lat) * Math.cos(dec));
  if (cosH < -1) return { angle: null, status: 'always_above' as const };
  if (cosH > 1) return { angle: null, status: 'never_reaches' as const };
  return { angle: radToDeg(Math.acos(cosH)), status: null };
}

function solarEventTimeUTC(params: {
  year: number;
  month: number;
  day: number;
  latitude: number;
  longitude: number;
  altitudeDeg: number;
  branch: 'rise' | 'set';
}): number | null {
  const jd = julianDay(params.year, params.month, params.day);
  const T = (jd - 2451545.0) / 36525.0;
  const { declination, equationOfTimeMinutes } = sunGeometry(T);
  const { angle } = hourAngle(params.latitude, declination, params.altitudeDeg);
  if (angle == null) return null;

  const noonMinutes = 720 - 4 * params.longitude - equationOfTimeMinutes;
  const noonUtcMs = Date.UTC(params.year, params.month - 1, params.day) + noonMinutes * 60 * 1000;
  const deltaMs = (angle / 15) * 60 * 60 * 1000;
  return noonUtcMs + (params.branch === 'rise' ? -deltaMs : deltaMs);
}

export function computeSunEvents({
  timestamp = Date.now(),
  latitude,
  longitude,
  utcOffsetSeconds = 0,
}: {
  timestamp?: number;
  latitude: number;
  longitude: number;
  utcOffsetSeconds?: number;
}): {
  sunriseMs: number[];
  sunsetMs: number[];
  civilDawnMs: number[];
  civilDuskMs: number[];
} {
  const results = {
    sunriseMs: [] as number[],
    sunsetMs: [] as number[],
    civilDawnMs: [] as number[],
    civilDuskMs: [] as number[],
  };

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return results;

  for (const offset of [-1, 0, 1, 2]) {
    const shifted = new Date(timestamp + utcOffsetSeconds * 1000 + offset * DAY_MS);
    const year = shifted.getUTCFullYear();
    const month = shifted.getUTCMonth() + 1;
    const day = shifted.getUTCDate();

    const base = { year, month, day, latitude, longitude };
    const sr = solarEventTimeUTC({ ...base, altitudeDeg: -0.833, branch: 'rise' });
    const ss = solarEventTimeUTC({ ...base, altitudeDeg: -0.833, branch: 'set' });
    const cd = solarEventTimeUTC({ ...base, altitudeDeg: -6, branch: 'rise' });
    const ck = solarEventTimeUTC({ ...base, altitudeDeg: -6, branch: 'set' });

    if (sr != null) results.sunriseMs.push(sr);
    if (ss != null) results.sunsetMs.push(ss);
    if (cd != null) results.civilDawnMs.push(cd);
    if (ck != null) results.civilDuskMs.push(ck);
  }

  results.sunriseMs.sort((a, b) => a - b);
  results.sunsetMs.sort((a, b) => a - b);
  results.civilDawnMs.sort((a, b) => a - b);
  results.civilDuskMs.sort((a, b) => a - b);

  return results;
}
