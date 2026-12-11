import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PrivateLibraryError, ProfileNotFoundError } from '@/application/errors';
import { MAX_ACHIEVEMENT_GAMES as MAX_ACHIEVEMENTS, MAX_PROFILES, isSteamId } from '@/application/live-library';
import { DEFAULT_QUERY, viewDef } from '@/domain/library-query';
import { FilterPanel } from '@/presentation/components/FilterPanel';
import { GameCard } from '@/presentation/components/GameCard';
import { GamePanelProvider } from '@/presentation/components/GamePanel';
import { ActiveFilters, GameTable, LoadMore, ViewTabs, countActive } from '@/presentation/components/LibraryChrome';
import { NavProvider, Results } from '@/presentation/components/navigation';
import { type Layout, Toolbar } from '@/presentation/components/Toolbar';
import { plural } from '@/presentation/format';
import { type RawParams, href, parseQuery } from '@/presentation/query-params';
import { library } from '@/server/container';

type Props = { params: Promise<{ ids: string }>; searchParams: Promise<RawParams> };

function parseIds(raw: string): string[] | null {
  const ids = decodeURIComponent(raw).split('-');
  return ids.length <= MAX_PROFILES && ids.every(isSteamId) ? ids : null;
}

// Leaves time for after(): looking up Metacritic for a batch of new games in the background.
export const maxDuration = 60;

export const metadata: Metadata = { title: 'Biblioteca · ¿qué jugamos hoy?' };

export default async function Page({ params, searchParams }: Props) {
  const ids = parseIds((await params).ids);
  if (!ids) notFound();
  const query = parseQuery(await searchParams);
  const layout: Layout = (await cookies()).get('layout')?.value === 'list' ? 'list' : 'grid';

  let data;
  try {
    data = await library.browse(ids, query);
  } catch (err) {
    if (err instanceof PrivateLibraryError) return <Problem title="Esta biblioteca es privada" text={`${err.message} Para verla, en Steam andá a Perfil → Editar perfil → Privacidad y poné «Detalles de juego» en Público.`} />;
    if (err instanceof ProfileNotFoundError) notFound();
    throw err;
  }
  const view = viewDef(query.view);
  const familyCount = data.owners.length - 1;

  return (
    <NavProvider>
      <GamePanelProvider me={data.me} owners={data.owners}>
      <header className="hero">
        <p className="eyebrow"><Link href="/" className="eyebrow__home">← Otro perfil</Link><span aria-hidden="true" className="dot" />Steam · {data.me}</p>
        <h1>¿Qué juego <span>jugamos hoy?</span></h1>
        <p className="lead">
          {familyCount > 0 ? `La biblioteca de ${data.me} y ${plural(familyCount, 'perfil más', 'perfiles más')} combinadas` : `La biblioteca de ${data.me}`},
          con reseñas de Steam, Metacritic y logros. Tocá un juego para ver su ficha.
        </p>
        {data.hiddenProfiles.length > 0 && (
          <p className="notice" role="status">No pudimos ver la biblioteca de {data.hiddenProfiles.join(', ')}: tiene los detalles de juego privados.</p>
        )}
      </header>

      <ViewTabs query={query} counts={data.viewCounts} />

      <div className="layout">
        <FilterPanel query={query} facets={data.facets} owners={data.owners} me={data.me} tagUniverse={data.tagUniverse.filter(([, n]) => n >= 5)} />

        <main id="main" className="main">
          <h2 className="sr-only">Resultados</h2>
          <div className="toolbar">
            <div className="toolbar__info">
              <p className="toolbar__count" aria-live="polite">{plural(data.total, 'juego', 'juegos')}</p>
              <p className="muted">{view.hint}</p>
            </div>
            <Toolbar query={query} sort={data.sort} layout={layout} activeCount={countActive(query)} />
          </div>
          <ActiveFilters query={query} me={data.me} />

          <Results>
            {data.items.length === 0 ? (
              <div className="empty">
                <span aria-hidden="true">🕹️</span>
                <p>No hay juegos con estos filtros.</p>
                <p className="muted">Probá sacando alguno, o bajá la popularidad mínima.</p>
                <Link className="btn btn--primary" href={href({ ...DEFAULT_QUERY, view: query.view, minReviews: 0 })} scroll={false}>Limpiar filtros</Link>
              </div>
            ) : layout === 'grid' ? (
              <div className="grid">
                {data.items.map((g, i) => (
                  <GameCard key={g.appId} game={g} rank={i + 1} query={query} me={data.me} owners={data.owners} priority={i < 4} />
                ))}
              </div>
            ) : (
              <GameTable games={data.items} me={data.me} owners={data.owners} />
            )}
            <LoadMore query={query} total={data.total} />
          </Results>
        </main>
      </div>

      <footer className="note">
        Puntaje = reseñas de Steam ajustadas por cantidad (65%) + Metacritic (35%) cuando existe. Sin tocar &lt; 15 min · Probado &lt; 2 h ·
        Jugado ≥ 2 h · Platino = todos los logros (de tus {MAX_ACHIEVEMENTS} juegos más jugados).
        Steam da Metacritic de a un juego por vez: se va completando solo con cada visita y al abrir cada ficha, y queda guardado para todos.
      </footer>
      </GamePanelProvider>
    </NavProvider>
  );
}

function Problem({ title, text }: { title: string; text: string }) {
  return (
    <main id="main" className="empty empty--page">
      <span aria-hidden="true">🔒</span>
      <h1>{title}</h1>
      <p className="muted">{text}</p>
      <Link className="btn btn--primary" href="/">Probar con otro perfil</Link>
    </main>
  );
}
