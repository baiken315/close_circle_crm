import { format } from 'date-fns';
import {
  WEEKDAYS,
  WEEKDAY_NAMES,
  MONTH_NAMES,
  nextOccurrence,
  type Weekday,
} from '../utils/recurrence';

type Kind = 'fixed' | 'nth' | 'after' | 'easter';

interface RecurrencePickerProps {
  /** recurrence_rule; null = same date every year */
  value: string | null;
  onChange: (rule: string | null) => void;
  /** YYYY-MM-DD already picked in the form; seeds sensible defaults when switching modes */
  seedDate?: string;
}

const selectClass =
  'px-2 py-1.5 bg-slate-700 border border-slate-600 rounded-lg text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-accent/50';

const ORDINAL_OPTIONS: Array<[string, string]> = [
  ['1', '1st'], ['2', '2nd'], ['3', '3rd'], ['4', '4th'], ['5', '5th'], ['-1', 'Last'],
];

function seedParts(seedDate?: string) {
  const [y, m, d] = (seedDate ?? '').slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return { month: 1, day: 1, weekday: 'mon' as Weekday, nth: 1 };
  const date = new Date(y, m - 1, d);
  return { month: m, day: d, weekday: WEEKDAYS[date.getDay()], nth: Math.min(Math.ceil(d / 7), 5) };
}

export function RecurrencePicker({ value, onChange, seedDate }: RecurrencePickerProps) {
  const parts = value ? value.split(':') : [];
  const kind: Kind = parts[0] === 'nth' || parts[0] === 'after' || parts[0] === 'easter' ? parts[0] : 'fixed';

  const switchKind = (next: Kind) => {
    const seed = seedParts(seedDate);
    if (next === 'fixed') onChange(null);
    else if (next === 'nth') onChange(`nth:${seed.month}:${seed.weekday}:${seed.nth}`);
    else if (next === 'after') onChange(`after:${seed.month}:${seed.day}:${seed.weekday}`);
    else onChange('easter:0');
  };

  // Replace one colon-separated segment of the rule
  const setPart = (index: number, v: string) => {
    const nextParts = [...parts];
    nextParts[index] = v;
    onChange(nextParts.join(':'));
  };

  const weekdaySelect = (index: number) => (
    <select value={parts[index]} onChange={(e) => setPart(index, e.target.value)} className={selectClass}>
      {WEEKDAYS.map((w, i) => <option key={w} value={w}>{WEEKDAY_NAMES[i]}</option>)}
    </select>
  );

  const monthSelect = (index: number) => (
    <select value={parts[index]} onChange={(e) => setPart(index, e.target.value)} className={selectClass}>
      {MONTH_NAMES.map((name, i) => <option key={name} value={String(i + 1)}>{name}</option>)}
    </select>
  );

  const next = value ? nextOccurrence('', value) : null;

  return (
    <div className="space-y-2">
      <select value={kind} onChange={(e) => switchKind(e.target.value as Kind)} className={`w-full ${selectClass}`}>
        <option value="fixed">Same date every year</option>
        <option value="nth">Nth weekday of a month (Thanksgiving, Mother's Day)</option>
        <option value="after">First weekday on or after a date (Election Day)</option>
        <option value="easter">Relative to Easter (Easter, Good Friday)</option>
      </select>

      {kind === 'nth' && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-400">
          <select value={parts[3]} onChange={(e) => setPart(3, e.target.value)} className={selectClass}>
            {ORDINAL_OPTIONS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
          {weekdaySelect(2)}
          <span>of</span>
          {monthSelect(1)}
        </div>
      )}

      {kind === 'after' && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-400">
          <span>First</span>
          {weekdaySelect(3)}
          <span>on or after</span>
          {monthSelect(1)}
          <input
            type="number"
            min={1}
            max={31}
            value={parts[2]}
            onChange={(e) => {
              const day = Math.min(Math.max(Number(e.target.value) || 1, 1), 31);
              setPart(2, String(day));
            }}
            className={`w-16 ${selectClass}`}
          />
        </div>
      )}

      {kind === 'easter' && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-400">
          <input
            type="number"
            min={0}
            max={99}
            value={Math.abs(Number(parts[1]))}
            onChange={(e) => {
              const days = Math.min(Math.max(Number(e.target.value) || 0, 0), 99);
              setPart(1, String(Number(parts[1]) < 0 ? -days : days));
            }}
            className={`w-16 ${selectClass}`}
          />
          <span>days</span>
          <select
            value={Number(parts[1]) < 0 ? 'before' : 'after'}
            onChange={(e) => {
              const days = Math.abs(Number(parts[1]));
              setPart(1, String(e.target.value === 'before' ? -days : days));
            }}
            className={selectClass}
          >
            <option value="before">before</option>
            <option value="after">after</option>
          </select>
          <span>Easter Sunday</span>
        </div>
      )}

      {next && (
        <p className="text-xs text-slate-500">Next: {format(next, 'EEEE, MMMM d, yyyy')}</p>
      )}
    </div>
  );
}
