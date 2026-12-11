import Image from 'next/image';
import Link from 'next/link';
import { type Game, achievementRatio } from '@/domain/game';
import type { LibraryQuery } from '@/domain/library-query';
import { STATUS_LABEL, compact, hours, playtime, tier } from '../format';
import { href, withChange } from '../query-params';
import { Owners } from './Owners';
import { ScoreRing } from './ScoreRing';

const storeUrl = (appId: number) => `https://store.steampowered.com/app/${appId}`;

export function GameCard({ game: g, rank, query, me, owners, priority }: {
  game: Game; rank: number; query: LibraryQuery; me: string; owners: readonly string[]; priority?: boolean;
}) {
  const ratio = achievementRatio(g.achievements);
  const chips = [...g.genres, ...g.tags.filter((t) => !(g.genres as readonly string[]).includes(t))].slice(0, 4);
  return (
    <article className="card">
      <a className="card__thumb" href={storeUrl(g.appId)} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true">
        {g.imageUrl ? (
          <Image src={g.imageUrl} alt="" width={460} height={215} sizes="(max-width: 700px) 100vw, 460px" priority={priority} />
        ) : <span className="card__noimg" aria-hidden="true">🎮</span>}
        <span className="status" data-status={g.status}>{STATUS_LABEL[g.status]}</span>
        <ScoreRing score={g.score} className="card__ring" />
        <span className="card__rank" aria-hidden="true">#{rank}</span>
      </a>
      <div className="card__body">
        <h3 className="card__title">
          <a href={storeUrl(g.appId)} target="_blank" rel="noopener noreferrer" title={g.description || undefined}>
            {g.name}<span className="sr-only"> (abre Steam en otra pestaña)</span>
          </a>
        </h3>
        <p className="sr-only">{g.score != null ? `Puntaje ${Math.round(g.score)} de 100. ` : ''}Estado: {STATUS_LABEL[g.status]}.</p>
        <p className="card__sub">{[g.year, g.developers].filter(Boolean).join(' · ') || ' '}</p>
        {chips.length > 0 && (
          <ul className="tags" aria-label="Etiquetas">
            {chips.map((t) => {
              const isGenre = (g.genres as readonly string[]).includes(t);
              const next = isGenre
                ? withChange(query, { genres: query.genres.includes(t) ? query.genres : [...query.genres, t] })
                : withChange(query, { tags: query.tags.includes(t) ? query.tags : [...query.tags, t] });
              return <li key={t}><Link href={href(next)} scroll={false} prefetch={false} title={`Filtrar por ${t}`}>{t}</Link></li>;
            })}
          </ul>
        )}
        <dl className="metrics">
          <div className="metric">
            <dt>Steam</dt>
            <dd data-tier={tier(g.steamPercent)} title={g.reviewLabel ?? undefined}>
              {g.steamPercent != null ? `${g.steamPercent}%` : '—'} <small>{g.reviewCount ? compact(g.reviewCount) : ''}</small>
            </dd>
          </div>
          <div className="metric">
            <dt>Metacritic</dt>
            <dd data-tier={tier(g.metacritic)}>{g.metacritic ?? '—'}</dd>
          </div>
          <div className="metric">
            <dt>Historia</dt>
            <dd data-tier="none" title={g.duration ? `Historia + extras: ${hours(g.duration.extra)} · 100%: ${hours(g.duration.completionist)}` : 'Sin dato de HowLongToBeat'}>
              {hours(g.duration?.main ?? null)}
            </dd>
          </div>
        </dl>
        {g.achievements && ratio != null && (
          <div className="ach">
            <div className="ach__row"><span>Logros {g.achievements.unlocked}/{g.achievements.total}</span><span>{Math.round(ratio * 100)}%</span></div>
            <svg className="ach__bar" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true" data-full={g.status === 'platinum' || undefined}>
              <rect className="ach__track" width="100" height="4" rx="2" />
              <rect className="ach__fill" width={Math.max(ratio * 100, 2)} height="4" rx="2" />
            </svg>
          </div>
        )}
        <div className="card__foot">
          <span>{g.playtimeMinutes ? `Jugaste ${playtime(g.playtimeMinutes)}` : 'Nunca lo abriste'}</span>
          <Owners names={g.owners} me={me} all={owners} />
        </div>
      </div>
    </article>
  );
}
