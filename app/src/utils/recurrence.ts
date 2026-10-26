// Yearly recurrence for important dates — mirror of api/src/recurrence.ts (keep in sync).
//
// recurrence_rule is null for fixed-date events: the stored date's month/day repeats yearly.
// Floating holidays carry a rule instead:
//   nth:<month>:<weekday>:<n>      nth weekday of a month; n = 1..5, or -1 for the last
//   after:<month>:<day>:<weekday>  first weekday on or after a day
//   easter:<offset>                days relative to Western Easter

export const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
export type Weekday = typeof WEEKDAYS[number];

export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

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
export function occurrenceInYear(date: string, rule: string | null | undefined, year: number): Date {
  const parts = rule ? rule.split(':') : [];
  if (parts[0] === 'nth') {
    const month = Number(parts[1]) - 1;
    const weekday = WEEKDAYS.indexOf(parts[2] as Weekday);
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
    const weekday = WEEKDAYS.indexOf(parts[3] as Weekday);
    return new Date(year, start.getMonth(), start.getDate() + ((weekday - start.getDay() + 7) % 7));
  }
  if (parts[0] === 'easter') {
    const easter = easterSunday(year);
    return new Date(year, easter.getMonth(), easter.getDate() + Number(parts[1]));
  }
  const [, month, day] = date.slice(0, 10).split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

// Next occurrence on or after today (local), as local midnight.
export function nextOccurrence(date: string, rule?: string | null, from: Date = new Date()): Date {
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const thisYear = occurrenceInYear(date, rule, today.getFullYear());
  return thisYear < today ? occurrenceInYear(date, rule, today.getFullYear() + 1) : thisYear;
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const ORDINALS: Record<string, string> = { '1': '1st', '2': '2nd', '3': '3rd', '4': '4th', '5': '5th', '-1': 'Last' };

// "4th Thursday of November", "First Tuesday on or after November 2", "2 days before Easter"
export function describeRule(rule: string | null | undefined): string {
  if (!rule) return '';
  const parts = rule.split(':');
  if (parts[0] === 'nth') {
    const weekday = WEEKDAY_NAMES[WEEKDAYS.indexOf(parts[2] as Weekday)];
    return `${ORDINALS[parts[3]] ?? parts[3]} ${weekday} of ${MONTH_NAMES[Number(parts[1]) - 1]}`;
  }
  if (parts[0] === 'after') {
    const weekday = WEEKDAY_NAMES[WEEKDAYS.indexOf(parts[3] as Weekday)];
    return `First ${weekday} on or after ${MONTH_NAMES[Number(parts[1]) - 1]} ${parts[2]}`;
  }
  if (parts[0] === 'easter') {
    const offset = Number(parts[1]);
    if (offset === 0) return 'Easter Sunday';
    const n = Math.abs(offset);
    return `${n} day${n === 1 ? '' : 's'} ${offset < 0 ? 'before' : 'after'} Easter`;
  }
  return rule;
}
