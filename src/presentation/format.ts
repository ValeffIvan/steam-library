import type { PlayStatus } from '@/domain/game';

export const STATUS_LABEL: Record<PlayStatus, string> = {
  new: 'Sin tocar',
  tried: 'Probado',
  played: 'Jugado',
  platinum: 'Platino',
};

/** Score tier → color token in CSS ([data-tier]). */
export function tier(score: number | null | undefined): 'a' | 'b' | 'c' | 'd' | 'e' | 'none' {
  if (score == null) return 'none';
  if (score >= 90) return 'a';
  if (score >= 80) return 'b';
  if (score >= 70) return 'c';
  if (score >= 55) return 'd';
  return 'e';
}

const nf = new Intl.NumberFormat('es-AR');
export const formatInt = (n: number) => nf.format(n);

export function compact(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace('.0', '')} M`;
  if (n >= 1e3) return `${Math.round(n / 1e3)} k`;
  return String(n);
}

export function playtime(minutes: number): string {
  if (!minutes) return '0 h';
  if (minutes < 60) return `${minutes} min`;
  const h = minutes / 60;
  return `${h >= 100 ? Math.round(h) : h.toFixed(1).replace('.0', '').replace('.', ',')} h`;
}

export function hours(h: number | null | undefined): string {
  if (h == null) return '—';
  return `${String(h).replace('.', ',')} h`;
}

const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
/** Unix seconds → "hace 3 días", "el mes pasado"… */
export function lastPlayed(unixSeconds: number, now = Date.now()): string {
  const days = Math.round((unixSeconds * 1000 - now) / 86_400_000);
  if (days > -1) return 'hoy';
  if (days > -30) return rtf.format(days, 'day');
  if (days > -365) return rtf.format(Math.round(days / 30), 'month');
  return rtf.format(Math.round(days / 365), 'year');
}

export function plural(n: number, one: string, many: string): string {
  return `${formatInt(n)} ${n === 1 ? one : many}`;
}
