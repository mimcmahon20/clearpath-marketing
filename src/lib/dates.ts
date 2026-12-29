/** Days are local calendar days, written YYYY-MM-DD, so a launch date never moves with the time zone. */
export const DAY = 86_400_000;
export const HOUR = 3_600_000;

const pad = (n: number) => String(n).padStart(2, "0");

export function toDay(date: Date | number): string {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(day: string, n: number): string {
  const d = fromDay(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
}

/** The same date some months later, or the last day of that month when it is shorter. */
export function addMonths(day: string, n: number): string {
  const d = fromDay(day);
  const date = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(date, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return toDay(d);
}

export function daysUntil(day: string, now: number): number {
  return Math.round((fromDay(day).getTime() - fromDay(toDay(now)).getTime()) / DAY);
}

/** "Jan 4", with the year only when it is not this one or the next few months. */
export function shortDay(value: string | number, now = Date.now()): string {
  const d = typeof value === "string" ? fromDay(value) : new Date(value);
  const far = Math.abs(d.getTime() - now) > 300 * DAY;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(far && { year: "numeric" }) });
}

export function longDay(value: string | number): string {
  const d = typeof value === "string" ? fromDay(value) : new Date(value);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** "Dec 28, 2026, 4:12 PM", for a record that has to say exactly when. */
export const longTime = (at: number) => new Date(at).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

/** "Today", "Tomorrow", "In 7 days" or "2 days ago". */
export function relativeDay(day: string, now: number): string {
  const n = daysUntil(day, now);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return n > 0 ? `In ${n} days` : `${-n} days ago`;
}
