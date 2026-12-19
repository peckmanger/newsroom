const rtf = new Intl.RelativeTimeFormat('de', { numeric: 'auto', style: 'short' });

export function timeAgo(ts: number, now = Date.now()): string {
  const s = Math.round((ts - now) / 1000);
  const abs = Math.abs(s);
  if (abs < 60) return 'gerade eben';
  if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  return new Date(ts).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
}

export const todayLabel = () =>
  new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });

/** Rough reading time in minutes for German or English text. */
export function readingMinutes(text: string): number {
  return Math.max(1, Math.round(text.split(/\s+/).length / 200));
}
