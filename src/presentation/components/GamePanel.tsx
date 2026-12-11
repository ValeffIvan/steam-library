'use client';
/**
 * The game panel: opens when you click a game and looks up, at that moment,
 * what the list doesn't carry (Metacritic, genres, players right now, price).
 * One <dialog> for the whole page; cards only hold a small summary.
 */
import Image from 'next/image';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { GameSummary } from '../game-summary';
import { STATUS_LABEL, compact, formatInt, hours, playtime, tier } from '../format';
import { Owners } from './Owners';
import { ScoreRing } from './ScoreRing';

interface Live {
  details: {
    metacritic: number | null; metacriticUrl: string | null; genres: string[];
    price: string | null; isFree: boolean; releaseDate: string | null; website: string | null;
  } | null;
  players: number | null;
  busy: boolean;
}

const Ctx = createContext<((g: GameSummary) => void) | null>(null);

export function GamePanelProvider({ me, owners, children }: { me: string; owners: readonly string[]; children: ReactNode }) {
  const [game, setGame] = useState<GameSummary | null>(null);
  const open = useCallback((g: GameSummary) => setGame(g), []);
  return (
    <Ctx.Provider value={open}>
      {children}
      {game && <Panel key={game.appId} game={game} me={me} owners={owners} onClose={() => setGame(null)} />}
    </Ctx.Provider>
  );
}

/** A button that opens the panel. `decorative` hides duplicates (the cover) from screen readers. */
export function OpenGame({ game, className, decorative, children }: {
  game: GameSummary; className?: string; decorative?: boolean; children: ReactNode;
}) {
  const open = useContext(Ctx);
  return (
    <button type="button" className={`open-game ${className ?? ''}`} onClick={() => open?.(game)}
      aria-haspopup="dialog" tabIndex={decorative ? -1 : undefined} aria-hidden={decorative || undefined}>
      {children}
    </button>
  );
}

function Panel({ game: g, me, owners, onClose }: { game: GameSummary; me: string; owners: readonly string[]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    const ctrl = new AbortController();
    fetch(`/api/game/${g.appId}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<Live>) : Promise.reject(new Error(String(r.status)))))
      .then(setLive)
      .catch((e: Error) => { if (e.name !== 'AbortError') setFailed(true); });
    return () => { ctrl.abort(); d?.close(); };
  }, [g.appId]);

  const meta = live?.details?.metacritic ?? g.metacritic;
  const loading = !live && !failed;
  const store = `https://store.steampowered.com/app/${g.appId}`;
  const hltb = `https://howlongtobeat.com/?q=${encodeURIComponent(g.name)}`;

  return (
    <dialog ref={ref} className="panel" aria-labelledby="panel-title" onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="panel__box">
        <button type="button" className="panel__close" onClick={onClose} aria-label="Cerrar">×</button>
        {g.imageUrl && <Image className="panel__img" src={g.imageUrl} alt="" width={460} height={215} sizes="(max-width: 640px) 100vw, 560px" />}
        <div className="panel__body">
          <div className="panel__head">
            <div>
              <h2 id="panel-title">{g.name}</h2>
              <p className="muted">{[g.year, g.developers].filter(Boolean).join(' · ')}</p>
            </div>
            <ScoreRing score={g.score} />
          </div>
          {g.description && <p className="panel__desc">{g.description}</p>}

          <dl className="panel__stats" aria-busy={loading}>
            <Stat label="Steam" tierOf={g.steamPercent}>
              {g.steamPercent != null ? `${g.steamPercent}%` : '—'}
              {g.reviewCount > 0 && <small>{g.reviewLabel ? `${g.reviewLabel} · ` : ''}{compact(g.reviewCount)} reseñas</small>}
            </Stat>
            <Stat label="Metacritic" tierOf={meta}>
              {loading && meta == null ? <span className="skeleton" /> : meta ?? '—'}
              {live?.details && meta == null && <small>Sin nota de la crítica</small>}
            </Stat>
            <Stat label="Jugando ahora">
              {loading ? <span className="skeleton" /> : live?.players != null ? formatInt(live.players) : '—'}
            </Stat>
            <Stat label="Precio">
              {loading ? <span className="skeleton" /> : live?.details?.isFree ? 'Gratis' : live?.details?.price ?? '—'}
            </Stat>
            <Stat label="Para terminarlo">
              {hours(g.duration?.main ?? null)}
              {g.duration && <small>Rápido {hours(g.duration.rushed)} · 100% {hours(g.duration.completionist)}</small>}
            </Stat>
            <Stat label="Tus horas">
              {g.playtimeMinutes ? playtime(g.playtimeMinutes) : '—'}
              <small>{STATUS_LABEL[g.status]}{g.achievements ? ` · logros ${g.achievements.unlocked}/${g.achievements.total}` : ''}</small>
            </Stat>
          </dl>

          {live?.busy && <p className="notice" role="status">Steam está ocupado y no pudimos traer todos los datos. Probá en un rato.</p>}
          {failed && <p className="notice" role="status">No pudimos traer los datos de Steam. Probá de nuevo.</p>}

          {(live?.details?.genres.length || g.tags.length) ? (
            <ul className="tags" aria-label="Géneros y etiquetas">
              {[...new Set([...(live?.details?.genres ?? []), ...g.tags])].slice(0, 8).map((t) => <li key={t}><span>{t}</span></li>)}
            </ul>
          ) : null}
          {live?.details?.releaseDate && <p className="muted small">Salió el {live.details.releaseDate}</p>}

          <div className="panel__owners"><span className="muted small">Lo tienen</span> <Owners names={g.owners} me={me} all={owners} /></div>

          <nav className="panel__links" aria-label="Más información">
            <a className="btn btn--primary" href={store} target="_blank" rel="noopener noreferrer">Ver en Steam</a>
            {live?.details?.metacriticUrl && <a className="btn" href={live.details.metacriticUrl} target="_blank" rel="noopener noreferrer">Metacritic</a>}
            <a className="btn" href={hltb} target="_blank" rel="noopener noreferrer">Cuánto dura (HowLongToBeat)</a>
            {live?.details?.website && <a className="btn" href={live.details.website} target="_blank" rel="noopener noreferrer nofollow">Sitio oficial</a>}
          </nav>
        </div>
      </div>
    </dialog>
  );
}

function Stat({ label, tierOf, children }: { label: string; tierOf?: number | null; children: ReactNode }) {
  return (
    <div className="panel__stat">
      <dt>{label}</dt>
      <dd data-tier={tierOf === undefined ? 'none' : tier(tierOf)}>{children}</dd>
    </div>
  );
}
