import { tier } from '../format';

const R = 20;
const C = 2 * Math.PI * R;

/** Circular score badge drawn with SVG attributes only (no inline styles). */
export function ScoreRing({ score, className }: { score: number | null; className?: string }) {
  if (score == null) return null;
  const v = Math.max(0, Math.min(100, score));
  return (
    <span className={`ring ${className ?? ''}`} data-tier={tier(score)} role="img" aria-label={`Puntaje ${Math.round(v)} de 100`}>
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle className="ring__bg" cx="24" cy="24" r={R} />
        <circle className="ring__fg" cx="24" cy="24" r={R} strokeDasharray={`${(v / 100) * C} ${C}`} transform="rotate(-90 24 24)" />
      </svg>
      <b>{Math.round(v)}</b>
    </span>
  );
}
