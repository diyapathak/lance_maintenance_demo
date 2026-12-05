const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** "5 min ago", "yesterday", "3 weeks ago". */
export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 60) return 'just now';
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), 'minute');
  if (abs < 86_400) return rtf.format(Math.round(seconds / 3600), 'hour');
  if (abs < 86_400 * 14) return rtf.format(Math.round(seconds / 86_400), 'day');
  if (abs < 86_400 * 60) return rtf.format(Math.round(seconds / (86_400 * 7)), 'week');
  return rtf.format(Math.round(seconds / (86_400 * 30)), 'month');
}

/** "Dec 5" or "Dec 5, 2025" when not this year. */
export function shortDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso); // date-only values: avoid timezone shift
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

/** "Due today" / "Due Dec 8" / "Overdue · Dec 1" for scheduled work. */
export function dueLabel(dateOnly: string): string {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (dateOnly === today) return 'Due today';
  return dateOnly < today ? `Overdue · ${shortDate(dateOnly)}` : `Due ${shortDate(dateOnly)}`;
}

/** True when the timestamp falls on today's local date. */
export function isToday(iso: string): boolean {
  return new Date(iso).toDateString() === new Date().toDateString();
}
