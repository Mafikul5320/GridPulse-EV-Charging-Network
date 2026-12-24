import type { ChargerType, DateRangePreset } from '@/types/gridpulse';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Formats a numeric amount in Bangladeshi Taka (BDT).
 * Example: formatBDT(19556200.5) -> "৳19,556,201"
 * When compact=true, large amounts condense cleanly (e.g. "৳19.56M", "৳245K").
 * Null, undefined, or non-finite values render cleanly as "Missing".
 */
export function formatBDT(amount: number | null | undefined, compact = false): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return 'Missing';
  }
  if (compact) {
    const abs = Math.abs(amount);
    const sign = amount < 0 ? '-' : '';
    if (abs >= 1_000_000) return `${sign}৳${(abs / 1_000_000).toFixed(2)}M`;
    if (abs >= 10_000) return `${sign}৳${(abs / 1_000).toFixed(1)}K`;
  }
  return `৳${Math.round(amount).toLocaleString('en-US')}`;
}

/**
 * Formats energy in kWh with comma grouping (and MWh option if huge).
 * Example: formatKwh(637449.97) -> "637,450 kWh"
 */
export function formatKwh(kwh: number, decimals = 0): string {
  if (!Number.isFinite(kwh)) return '0 kWh';
  const formatted = kwh.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${formatted} kWh`;
}

/**
 * Formats a session duration given in minutes into human-readable text.
 * Example: 95 -> "1h 35m", 42 -> "42m", 0 -> "0m"
 */
export function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes)) return '0m';
  const rounded = Math.round(minutes);
  if (rounded < 0) return `${rounded}m`;
  if (rounded < 60) return `${rounded}m`;
  const hrs = Math.floor(rounded / 60);
  const mins = rounded % 60;
  return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
}

/**
 * Returns the rated kW capacity of a charger type string.
 */
export function getChargerRatedKw(type: ChargerType): number {
  if (type === 'DC 120kW') return 120;
  if (type === 'DC 50kW') return 50;
  return 22;
}

/**
 * Extracts "YYYY-MM-DD" directly from an ISO-like timestamp string without
 * converting timezones, ensuring Dhaka wall-clock dates never shift in UTC browsers.
 */
export function extractDateKey(isoString: string): string {
  return isoString.slice(0, 10);
}

export interface WallClockParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dayOfWeek: number; // 0 = Sun .. 6 = Sat
  utcMs: number;
}

const ISO_WALL_CLOCK_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/;

/**
 * Extracts wall-clock date/time components directly from "YYYY-MM-DDTHH:mm:ss"
 * without timezone conversion so calculations are identical in every browser timezone.
 */
export function extractWallClockParts(isoString: string): WallClockParts | null {
  const m = ISO_WALL_CLOCK_RE.exec(isoString);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = Number(m[6]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }
  const utcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day, hour, minute, second, dayOfWeek: check.getUTCDay(), utcMs };
}

/**
 * Parses a local ISO datetime string ("YYYY-MM-DDTHH:mm:ss") into a Date.
 * Returns null if invalid.
 */
export function parseLocalDateTime(isoString: string): Date | null {
  const parts = extractWallClockParts(isoString);
  if (parts) return new Date(parts.utcMs);
  const dt = new Date(isoString);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

/**
 * Computes duration in minutes between two ISO timestamps using wall-clock UTC math.
 */
export function getDurationMinutes(startIso: string, endIso: string): number {
  const s = extractWallClockParts(startIso);
  const e = extractWallClockParts(endIso);
  if (s && e) return (e.utcMs - s.utcMs) / 60_000;
  const start = parseLocalDateTime(startIso);
  const end = parseLocalDateTime(endIso);
  if (!start || !end) return 0;
  return (end.getTime() - start.getTime()) / 60_000;
}

/**
 * Formats "YYYY-MM-DD" into "Nov 20" (or "Nov 20, 2026" when includeYear=true).
 */
export function formatShortDate(dateKey: string, includeYear = false): string {
  const parts = dateKey.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey;
  const [year, month, day] = parts;
  const monthLabel = MONTH_NAMES[(month - 1 + 12) % 12] ?? '';
  return includeYear ? `${monthLabel} ${day}, ${year}` : `${monthLabel} ${day}`;
}

/**
 * Formats "YYYY-MM-DDTHH:mm:ss" into "Dec 18, 07:44".
 */
export function formatDateTime(isoString: string): string {
  const datePart = formatShortDate(isoString.slice(0, 10));
  const timePart = isoString.slice(11, 16);
  return timePart ? `${datePart}, ${timePart}` : datePart;
}

/**
 * Formats a signed percentage delta (e.g. "+4.2%", "-1.5%").
 */
export function formatSignedPercent(value: number | null, decimals = 1): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}%`;
}

/**
 * Parses `meta.period` (e.g. "2026-11-20 to 2026-12-19") into min/max YYYY-MM-DD bounds.
 */
export function parsePeriodBounds(periodStr: string): { minDate: string; maxDate: string } {
  const parts = periodStr.split(' to ').map((s) => s.trim());
  if (parts.length === 2 && /^\d{4}-\d{2}-\d{2}$/.test(parts[0]) && /^\d{4}-\d{2}-\d{2}$/.test(parts[1])) {
    return { minDate: parts[0], maxDate: parts[1] };
  }
  return { minDate: '2026-11-20', maxDate: '2026-12-19' };
}

/**
 * Shifts a "YYYY-MM-DD" date string by a whole number of days in pure calendar math.
 */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Returns inclusive number of calendar days between startDate and endDate.
 */
export function countDaysInclusive(startDate: string, endDate: string): number {
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  return Math.max(0, Math.floor((endUtc - startUtc) / 86_400_000) + 1);
}

/**
 * Enumerates every "YYYY-MM-DD" date inclusively from startDate to endDate.
 */
export function enumerateDates(startDate: string, endDate: string): string[] {
  const total = countDaysInclusive(startDate, endDate);
  const dates: string[] = [];
  for (let i = 0; i < total; i++) {
    dates.push(shiftDateKey(startDate, i));
  }
  return dates;
}

/**
 * Computes start/end YYYY-MM-DD bounds for a preset anchored to the dataset's maxDate.
 */
export function getPresetRange(
  preset: Exclude<DateRangePreset, 'custom'>,
  minDate: string,
  maxDate: string
): { startDate: string; endDate: string } {
  if (preset === '7d') {
    const start = shiftDateKey(maxDate, -6);
    return { startDate: start < minDate ? minDate : start, endDate: maxDate };
  }
  if (preset === '14d') {
    const start = shiftDateKey(maxDate, -13);
    return { startDate: start < minDate ? minDate : start, endDate: maxDate };
  }
  return { startDate: minDate, endDate: maxDate };
}
