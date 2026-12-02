import type { UnitSystem } from './types';

export const KM_PER_MILE = 1.609344;
export const ML_PER_OZ = 29.5735;

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function cToF(c: number): number {
  return (c * 9) / 5 + 32;
}

export function fToC(f: number): number {
  return ((f - 32) * 5) / 9;
}

export function msToMph(ms: number): number {
  return ms * 2.2369362921;
}

export function mphToMs(mph: number): number {
  return mph / 2.2369362921;
}

export function msToKmh(ms: number): number {
  return ms * 3.6;
}

export function kmhToMs(kmh: number): number {
  return kmh / 3.6;
}

export function mmToInches(mm: number): number {
  return mm * 0.0393701;
}

export function inchesToMm(inches: number): number {
  return inches / 0.0393701;
}

export function mlToOz(ml: number): number {
  return ml / ML_PER_OZ;
}

export function metersToMiles(m: number): number {
  return m / 1609.344;
}

export function metersToKm(m: number): number {
  return m / 1000;
}

export function formatTemp(tempC: number, unitSystem: UnitSystem, decimals = 0): string {
  if (!Number.isFinite(tempC)) return '—';
  const val = unitSystem === 'imperial' ? cToF(tempC) : tempC;
  const formatted = decimals > 0 ? val.toFixed(decimals) : String(Math.round(val));
  return `${formatted}°`;
}

export function formatTempWithUnit(tempC: number, unitSystem: UnitSystem, decimals = 0): string {
  if (!Number.isFinite(tempC)) return '—';
  const suffix = unitSystem === 'imperial' ? '°F' : '°C';
  const val = unitSystem === 'imperial' ? cToF(tempC) : tempC;
  const formatted = decimals > 0 ? val.toFixed(decimals) : String(Math.round(val));
  return `${formatted}${suffix}`;
}

export function formatTempDelta(deltaC: number, unitSystem: UnitSystem): string {
  const val = unitSystem === 'imperial' ? deltaC * (9 / 5) : deltaC;
  const rounded = Math.round(val);
  const unit = unitSystem === 'imperial' ? '°F' : '°C';
  return `${rounded >= 0 ? '+' : ''}${rounded}${unit}`;
}

export function formatWind(windMs: number, unitSystem: UnitSystem): string {
  if (!Number.isFinite(windMs)) return '—';
  if (unitSystem === 'imperial') {
    return `${Math.round(msToMph(windMs))} mph`;
  }
  return `${Math.round(msToKmh(windMs))} km/h`;
}

export function formatWindValue(windMs: number, unitSystem: UnitSystem): number {
  return unitSystem === 'imperial' ? Math.round(msToMph(windMs)) : Math.round(msToKmh(windMs));
}

export function windUnitLabel(unitSystem: UnitSystem): string {
  return unitSystem === 'imperial' ? 'mph' : 'km/h';
}

export function formatPrecip(precipMm: number, unitSystem: UnitSystem): string {
  if (!Number.isFinite(precipMm)) return '0';
  if (unitSystem === 'imperial') {
    const inches = mmToInches(precipMm);
    return inches < 0.01 && inches > 0 ? '<0.01"' : `${inches.toFixed(2)}"`;
  }
  return precipMm < 0.1 && precipMm > 0 ? '<0.1 mm' : `${precipMm.toFixed(1)} mm`;
}

export function formatFluid(ml: number, unitSystem: UnitSystem): string {
  if (!Number.isFinite(ml)) return '—';
  if (unitSystem === 'imperial') {
    return `${Math.round(mlToOz(ml))} oz`;
  }
  return `${Math.round(ml / 10) * 10} ml`;
}

export function formatVisibility(meters: number, unitSystem: UnitSystem): string {
  if (!Number.isFinite(meters)) return '—';
  if (unitSystem === 'imperial') {
    const mi = metersToMiles(meters);
    return mi >= 10 ? '10+ mi' : `${mi.toFixed(1)} mi`;
  }
  const km = metersToKm(meters);
  return km >= 16 ? '16+ km' : `${km.toFixed(1)} km`;
}

export function secPerKmToUnit(secPerKm: number, unitSystem: UnitSystem): number {
  return unitSystem === 'imperial' ? secPerKm * KM_PER_MILE : secPerKm;
}

export function unitPaceToSecPerKm(secPerUnit: number, unitSystem: UnitSystem): number {
  return unitSystem === 'imperial' ? secPerUnit / KM_PER_MILE : secPerUnit;
}

export function formatPace(secPerKm: number, unitSystem: UnitSystem): string {
  if (!Number.isFinite(secPerKm) || secPerKm <= 0) return '—';
  const totalSec = Math.round(secPerKmToUnit(secPerKm, unitSystem));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const suffix = unitSystem === 'imperial' ? '/mi' : '/km';
  return `${mins}:${secs.toString().padStart(2, '0')}${suffix}`;
}

export function formatPaceCompact(secPerKm: number, unitSystem: UnitSystem): string {
  if (!Number.isFinite(secPerKm) || secPerKm <= 0) return '—';
  const totalSec = Math.round(secPerKmToUnit(secPerKm, unitSystem));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatPaceDelta(deltaSecPerKm: number, unitSystem: UnitSystem): string {
  if (!Number.isFinite(deltaSecPerKm)) return '0s';
  const deltaUnit = Math.round(secPerKmToUnit(deltaSecPerKm, unitSystem));
  const suffix = unitSystem === 'imperial' ? '/mi' : '/km';
  if (deltaUnit === 0) return `0s${suffix}`;
  return `${deltaUnit > 0 ? '+' : ''}${deltaUnit}s${suffix}`;
}

export function compassDirection(deg: number): string {
  if (!Number.isFinite(deg)) return '—';
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const normalized = ((deg % 360) + 360) % 360;
  return dirs[Math.round(normalized / 22.5) % 16];
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
