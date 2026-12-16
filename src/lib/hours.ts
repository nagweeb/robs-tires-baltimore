export type Span = [number, number];
export type Week = (Span | null)[];
export type Exceptions = Record<string, Span | null>;

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ZONE = 'America/New_York';

/** Wall clock in Baltimore, whatever the visitor's own timezone. Handles daylight saving. */
export function localClock(now: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: ZONE, hourCycle: 'h23', weekday: 'long',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(now).map((p) => [p.type, p.value]),
  );
  return {
    day: DAYS.indexOf(parts.weekday),
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    date: `${parts.year}-${parts.month}-${parts.day}`,
  };
}

export function formatTime(m: number) {
  const h = Math.floor(m / 60);
  const min = m % 60;
  return `${h % 12 || 12}${min ? `:${String(min).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
}

export const formatSpan = (s: Span | null) => (s ? `${formatTime(s[0])} to ${formatTime(s[1])}` : 'Closed');

function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Major US holidays on which a shop may keep different hours. */
export function holiday(date: string): string | null {
  const [y, m, d] = date.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  if (m === 1 && d === 1) return "New Year's Day";
  if (m === 5 && dow === 1 && d > 24) return 'Memorial Day';
  if (m === 7 && d === 4) return 'Independence Day';
  if (m === 9 && dow === 1 && d < 8) return 'Labor Day';
  if (m === 11 && dow === 4 && d > 21 && d < 29) return 'Thanksgiving';
  if (m === 12 && d === 24) return 'Christmas Eve';
  if (m === 12 && d === 25) return 'Christmas Day';
  if (m === 12 && d === 31) return "New Year's Eve";
  return null;
}

export interface Status {
  open: boolean;
  closingSoon: boolean;
  day: number;
  today: Span | null;
  /** Short status, for example "Open until 6 PM" */
  label: string;
  /** Set when hours may differ from the regular week and no exception is recorded. */
  holiday: string | null;
}

export function getStatus(now: Date, week: Week, exceptions: Exceptions = {}): Status {
  const { day, minutes, date } = localClock(now);
  const spanFor = (offset: number) => {
    const key = addDays(date, offset);
    return key in exceptions ? exceptions[key] : week[(day + offset) % 7];
  };
  const today = spanFor(0);
  const open = !!today && minutes >= today[0] && minutes < today[1];
  const base = { day, today, holiday: date in exceptions ? null : holiday(date) };
  if (open) {
    const left = today![1] - minutes;
    return { ...base, open, closingSoon: left <= 30, label: `Open until ${formatTime(today![1])}` };
  }
  if (today && minutes < today[0]) {
    return { ...base, open, closingSoon: false, label: `Closed, opens today at ${formatTime(today[0])}` };
  }
  for (let i = 1; i <= 7; i++) {
    const s = spanFor(i);
    if (s) {
      const when = i === 1 ? 'tomorrow' : DAYS[(day + i) % 7];
      return { ...base, open, closingSoon: false, label: `Closed, opens ${when} at ${formatTime(s[0])}` };
    }
  }
  return { ...base, open, closingSoon: false, label: 'Closed' };
}