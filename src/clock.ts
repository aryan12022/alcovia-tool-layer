import {DateTime} from 'luxon';

export const IST_ZONE = 'Asia/Kolkata';

const ISO_WITH_OFFSET_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;

const YYYY_MM_DD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DD_MM_YYYY_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

/**
 * Parse an ISO-8601 datetime string that MUST include an explicit timezone offset (Z or ±HH:MM).
 * Returns null if the format is invalid or lacks an offset.
 */
export function parseIsoWithOffset(input: string): DateTime | null {
  if (typeof input !== 'string' || !ISO_WITH_OFFSET_RE.test(input.trim())) {
    return null;
  }
  const dt = DateTime.fromISO(input.trim(), {setZone: true});
  return dt.isValid ? dt : null;
}

/**
 * Format a Luxon DateTime in Asia/Kolkata (+05:30) without milliseconds: e.g. 2026-12-22T18:00:00+05:30
 */
export function toIstIso(dt: DateTime): string {
  return dt.setZone(IST_ZONE).toISO({suppressMilliseconds: true})!;
}

/**
 * Parse an instant from data files (all have Z or +05:30) and normalize to Asia/Kolkata.
 */
export function toIstDateTime(iso: string): DateTime {
  return DateTime.fromISO(iso, {setZone: true}).setZone(IST_ZONE);
}

/**
 * Check if a YYYY-MM-DD string is strictly valid.
 */
export function isStrictYyyyMmDd(input: string): boolean {
  if (!YYYY_MM_DD_RE.test(input)) return false;
  const dt = DateTime.fromISO(input, {zone: IST_ZONE});
  return dt.isValid && dt.toISODate() === input;
}

/**
 * Normalize mixed date strings from progress_logs.json (YYYY-MM-DD or DD/MM/YYYY) into YYYY-MM-DD.
 * Returns null if unparseable or invalid calendar date.
 */
export function normalizeDateString(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();

  if (YYYY_MM_DD_RE.test(trimmed)) {
    const dt = DateTime.fromISO(trimmed, {zone: IST_ZONE});
    return dt.isValid && dt.toISODate() === trimmed ? trimmed : null;
  }

  const ddmmyyyy = trimmed.match(DD_MM_YYYY_RE);
  if (ddmmyyyy) {
    const [, dd, mm, yyyy] = ddmmyyyy;
    const iso = `${yyyy}-${mm}-${dd}`;
    const dt = DateTime.fromISO(iso, {zone: IST_ZONE});
    return dt.isValid && dt.toISODate() === iso ? iso : null;
  }

  return null;
}

/**
 * F016: Winter break runs from 2026-12-30 through 2027-01-03 inclusive (IST calendar dates).
 */
export function isWinterBreak(dt: DateTime): boolean {
  const istDate = dt.setZone(IST_ZONE).toISODate();
  if (!istDate) return false;
  return istDate >= '2026-12-30' && istDate <= '2027-01-03';
}
