'use client';
import type { LibraryQuery, SortKey } from '@/domain/library-query';
import { href, withChange } from '../query-params';
import { useNav } from './navigation';
import { SearchBox } from './SearchBox';

export type Layout = 'grid' | 'list';

const SORT_LABEL: Record<SortKey, string> = {
  score: 'Mejor puntaje',
  popular: 'Más populares',
  critic: 'Mejor Metacritic',
  shortest: 'Más cortos primero',
  longest: 'Más largos primero',
  hours: 'Más horas jugadas',
  recent: 'Jugados hace poco',
  completion: 'Más cerca del 100%',
  newest: 'Más nuevos',
  name: 'Nombre (A–Z)',
};

/** A preference, not a filter: kept in a cookie so shared links stay clean. */
function saveLayout(l: Layout) {
  document.cookie = `layout=${l}; path=/; max-age=31536000; samesite=lax`;
}

export function Toolbar({ query, sort, layout, activeCount }: { query: LibraryQuery; sort: SortKey; layout: Layout; activeCount: number }) {
  const { go, refresh, setFiltersOpen } = useNav();
  const setLayout = (l: Layout) => {
    saveLayout(l);
    refresh();
  };
  return (
    <div className="toolbar__actions">
      <SearchBox query={query} />
      <button type="button" className="btn btn--filters" onClick={() => setFiltersOpen(true)} aria-haspopup="dialog" data-active={activeCount > 0 || undefined}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
        Filtros{activeCount ? <span className="btn__badge">{activeCount}</span> : null}
      </button>
      <label className="sr-only" htmlFor="sort">Ordenar por</label>
      <select id="sort" className="input input--auto" value={sort}
        onChange={(e) => go(href(withChange(query, { sort: e.target.value as SortKey })))}>
        {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => <option key={k} value={k}>{SORT_LABEL[k]}</option>)}
      </select>
      <div className="seg" role="group" aria-label="Vista">
        {(['grid', 'list'] as const).map((l) => (
          <button key={l} type="button" aria-pressed={layout === l} title={l === 'grid' ? 'Tarjetas' : 'Lista'}
            onClick={() => setLayout(l)}>
            {l === 'grid'
              ? <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="3" width="8" height="8" rx="2" /><rect x="13" y="3" width="8" height="8" rx="2" /><rect x="3" y="13" width="8" height="8" rx="2" /><rect x="13" y="13" width="8" height="8" rx="2" /></svg>
              : <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="4" width="18" height="3" rx="1.5" /><rect x="3" y="10.5" width="18" height="3" rx="1.5" /><rect x="3" y="17" width="18" height="3" rx="1.5" /></svg>}
            <span className="sr-only">{l === 'grid' ? 'Tarjetas' : 'Lista'}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
