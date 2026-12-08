// Relative article dates, as news apps show them: "Just now", "5m ago",
// "3h ago", "2d ago", then "Dec 8" (with the year once it is not this year).

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function relativeDate(raw: string | undefined, now: Date = new Date()): string {
  if (!raw) return '';
  const date = new Date(raw);
  if (isNaN(date.getTime())) return raw.substring(0, 16);
  const age = now.getTime() - date.getTime();
  if (age < 0) return absoluteDate(date, now);
  if (age < MINUTE) return 'Just now';
  if (age < HOUR) return `${Math.floor(age / MINUTE)}m ago`;
  if (age < DAY) return `${Math.floor(age / HOUR)}h ago`;
  if (age < 7 * DAY) return `${Math.floor(age / DAY)}d ago`;
  return absoluteDate(date, now);
}

function absoluteDate(date: Date, now: Date): string {
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}
