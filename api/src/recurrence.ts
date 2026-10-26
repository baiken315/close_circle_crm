// Yearly recurrence for important dates.
//
// important_dates.recurrence_rule is NULL for fixed-date events (birthdays, Christmas):
// the stored DATE's month/day repeats every year. Floating holidays carry a rule instead:
//   nth:<month>:<weekday>:<n>      nth weekday of a month; n = 1..5, or -1 for the last
//                                  (Thanksgiving = nth:11:thu:4, Memorial Day = nth:5:mon:-1)
//   after:<month>:<day>:<weekday>  first weekday on or after a day
//                                  (US Election Day = after:11:2:tue)
//   easter:<offset>                days relative to Western Easter (Good Friday = easter:-2)
// Mirrored in app/src/utils/recurrence.ts — keep the two in sync.

export const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

const RULE_RE = /^(nth:(1[0-2]|[1-9]):(sun|mon|tue|wed|thu|fri|sat):(-1|[1-5])|after:(1[0-2]|[1-9]):(3[01]|[12]\d|[1-9]):(sun|mon|tue|wed|thu|fri|sat)|easter:-?\d{1,3})$/;

export function isValidRule(rule: string): boolean {
  return RULE_RE.test(rule);
}

// Western (Gregorian) Easter Sunday — anonymous Gregorian algorithm
function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

// The event's date in a given year, as local midnight.
// `date` is the stored YYYY-MM-DD; only its month/day matter when there is no rule.
export function occurrenceInYear(date: string, rule: string | null | undefined, year: number): Date {
  const parts = rule ? rule.split(':') : [];
  if (parts[0] === 'nth') {
    const month = Number(parts[1]) - 1;
    const weekday = WEEKDAYS.indexOf(parts[2] as typeof WEEKDAYS[number]);
    const n = Number(parts[3]);
    if (n === -1) {
      const last = new Date(year, month + 1, 0);
      return new Date(year, month, last.getDate() - ((last.getDay() - weekday + 7) % 7));
    }
    const first = new Date(year, month, 1);
    return new Date(year, month, 1 + ((weekday - first.getDay() + 7) % 7) + (n - 1) * 7);
  }
  if (parts[0] === 'after') {
    const start = new Date(year, Number(parts[1]) - 1, Number(parts[2]));
    const weekday = WEEKDAYS.indexOf(parts[3] as typeof WEEKDAYS[number]);
    return new Date(year, start.getMonth(), start.getDate() + ((weekday - start.getDay() + 7) % 7));
  }
  if (parts[0] === 'easter') {
    const easter = easterSunday(year);
    return new Date(year, easter.getMonth(), easter.getDate() + Number(parts[1]));
  }
  const [, month, day] = date.slice(0, 10).split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

// Next occurrence on or after `from`'s calendar day, as local midnight.
export function nextOccurrence(date: string, rule: string | null | undefined, from: Date = new Date()): Date {
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const thisYear = occurrenceInYear(date, rule, today.getFullYear());
  return thisYear < today ? occurrenceInYear(date, rule, today.getFullYear() + 1) : thisYear;
}

export function daysUntil(date: string, rule: string | null | undefined, from: Date = new Date()): number {
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  // round, not floor: a DST change between the two midnights adds/removes an hour
  return Math.round((nextOccurrence(date, rule, from).getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// DuckDB returns DATE columns as JS Date objects (UTC midnight); normalize to YYYY-MM-DD.
export function normalizeDbDate(raw: unknown): string {
  if (raw instanceof Date) {
    return `${raw.getUTCFullYear()}-${String(raw.getUTCMonth() + 1).padStart(2, '0')}-${String(raw.getUTCDate()).padStart(2, '0')}`;
  }
  return String(raw ?? '').slice(0, 10);
}

// Adds date (normalized), next_date and days_until to an important_dates row.
export function enrichDate<T extends Record<string, unknown>>(row: T, from: Date = new Date()) {
  const date = normalizeDbDate(row['date']);
  const rule = (row['recurrence_rule'] as string | null | undefined) ?? null;
  return {
    ...row,
    date,
    next_date: toISODate(nextOccurrence(date, rule, from)),
    days_until: daysUntil(date, rule, from),
  };
}
