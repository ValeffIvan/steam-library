/** Server components: view tabs, active-filter pills, list layout, load more. */
import Image from 'next/image';
import Link from 'next/link';
import type { Game } from '@/domain/game';
import { DEFAULT_LIMIT, DEFAULT_QUERY, type LibraryQuery, VIEWS, type ViewId, viewDef } from '@/domain/library-query';
import { STATUS_LABEL, compact, formatInt, hours, playtime, tier } from '../format';
import { href, withChange } from '../query-params';
import { Owners } from './Owners';

export function ViewTabs({ query, counts }: { query: LibraryQuery; counts: Record<ViewId, number> }) {
  return (
    <nav className="views" aria-label="Vistas">
      {VIEWS.map((v) => (
        <Link key={v.id} href={href(withChange(query, { view: v.id, sort: null }))} scroll={false}
          className="view" aria-current={query.view === v.id ? 'page' : undefined}>
          <span aria-hidden="true">{v.icon}</span> {v.label} <em>{formatInt(counts[v.id])}</em>
        </Link>
      ))}
    </nav>
  );
}

export function ActiveFilters({ query, me }: { query: LibraryQuery; me: string }) {
  const pills: Array<{ label: string; next: LibraryQuery }> = [];
  const without = <K extends 'status' | 'genres' | 'modes' | 'tags' | 'owners'>(k: K, v: string) =>
    withChange(query, { [k]: (query[k] as string[]).filter((x) => x !== v) } as Partial<LibraryQuery>);
  if (query.q) pills.push({ label: `“${query.q}”`, next: withChange(query, { q: '' }) });
  query.status.forEach((v) => pills.push({ label: STATUS_LABEL[v], next: without('status', v) }));
  query.genres.forEach((v) => pills.push({ label: v, next: without('genres', v) }));
  query.modes.forEach((v) => pills.push({ label: v, next: without('modes', v) }));
  query.tags.forEach((v) => pills.push({ label: v, next: without('tags', v) }));
  query.owners.forEach((v) => pills.push({ label: v === me ? 'Vos' : v, next: without('owners', v) }));
  if (query.maxHours != null) pills.push({ label: `≤ ${query.maxHours} h`, next: withChange(query, { maxHours: null }) });
  if (query.onlyKnownDuration) pills.push({ label: 'Con duración', next: withChange(query, { onlyKnownDuration: false }) });
  if (query.minScore) pills.push({ label: `Puntaje ${query.minScore}+`, next: withChange(query, { minScore: 0 }) });
  // Popularity is on by default and hides niche games: always show it so it's never a silent filter.
  if (query.minReviews > 0 && !viewDef(query.view).ignoresPopularity) {
    pills.push({ label: `≥ ${formatInt(query.minReviews)} reseñas`, next: withChange(query, { minReviews: 0 }) });
  }
  if (!pills.length) return null;
  const clear = { ...DEFAULT_QUERY, view: query.view, minReviews: 0 };
  return (
    <ul className="active" aria-label="Filtros activos">
      {pills.length > 1 && <li><Link className="active__clear" href={href(clear)} scroll={false} prefetch={false}>Limpiar todo</Link></li>}
      {pills.map((p, i) => (
        <li key={`${i}-${p.label}`}>
          <Link href={href(p.next)} scroll={false} prefetch={false} aria-label={`Quitar filtro ${p.label}`}>{p.label}<span aria-hidden="true">×</span></Link>
        </li>
      ))}
    </ul>
  );
}

export function countActive(q: LibraryQuery): number {
  return q.status.length + q.genres.length + q.modes.length + q.tags.length + q.owners.length
    + (q.q ? 1 : 0) + (q.maxHours != null ? 1 : 0) + (q.onlyKnownDuration ? 1 : 0) + (q.minScore ? 1 : 0);
}

export function GameTable({ games, me, owners }: { games: Game[]; me: string; owners: readonly string[] }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col" className="num">#</th><th scope="col"><span className="sr-only">Portada</span></th><th scope="col">Juego</th>
            <th scope="col" className="num">Puntaje</th><th scope="col" className="num">Steam</th><th scope="col" className="num">Meta</th>
            <th scope="col" className="num">Historia</th><th scope="col" className="num">Tus horas</th><th scope="col" className="num">Logros</th>
            <th scope="col">Estado</th><th scope="col">Dueños</th>
          </tr>
        </thead>
        <tbody>
          {games.map((g, i) => (
            <tr key={g.appId}>
              <td className="num muted">{i + 1}</td>
              <td>{g.imageUrl && <Image src={g.imageUrl} alt="" width={116} height={54} className="table__img" />}</td>
              <td>
                <a className="table__name" href={`https://store.steampowered.com/app/${g.appId}`} target="_blank" rel="noopener noreferrer">{g.name}</a>
                <div className="muted small">{[g.genres.slice(0, 2).join(', '), g.year].filter(Boolean).join(' · ')}</div>
              </td>
              <td className="num">{g.score != null ? <span className="pill-score" data-tier={tier(g.score)}>{Math.round(g.score)}</span> : '—'}</td>
              <td className="num">{g.steamPercent != null ? `${g.steamPercent}%` : '—'}<div className="muted small">{compact(g.reviewCount)}</div></td>
              <td className="num" data-tier={tier(g.metacritic)}>{g.metacritic ?? '—'}</td>
              <td className="num">{hours(g.duration?.main ?? null)}</td>
              <td className="num">{playtime(g.playtimeMinutes)}</td>
              <td className="num">{g.achievements ? `${g.achievements.unlocked}/${g.achievements.total}` : '—'}</td>
              <td><span className="status status--inline" data-status={g.status}>{STATUS_LABEL[g.status]}</span></td>
              <td><Owners names={g.owners} me={me} all={owners} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function LoadMore({ query, total }: { query: LibraryQuery; total: number }) {
  if (total <= query.limit) return null;
  return (
    <Link className="btn btn--primary load-more" href={href(withChange(query, { limit: query.limit + DEFAULT_LIMIT }))} scroll={false}>
      Mostrar más <span className="muted-inv">({formatInt(total - query.limit)} restantes)</span>
    </Link>
  );
}
