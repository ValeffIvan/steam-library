'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { GENRES, PLAY_MODES, PLAY_STATUSES } from '@/domain/game';
import { DEFAULT_QUERY, DURATION_STEPS, type FacetCounts, type LibraryQuery, MIN_REVIEW_STEPS } from '@/domain/library-query';
import { STATUS_LABEL, formatInt } from '../format';
import { href, toggle, withChange } from '../query-params';
import { useNav } from './navigation';

const TOP_TAGS = 24;
const HIDDEN_TAGS = new Set<string>([...GENRES, 'Un jugador', 'Multijugador', 'Cooperativo', 'Simulación', 'Free to Play', 'Acceso anticipado']);

interface Props {
  query: LibraryQuery;
  facets: FacetCounts;
  owners: readonly string[];
  me: string;
  tagUniverse: Array<[string, number]>;
}

export function FilterPanel({ query, facets, owners, me, tagUniverse }: Props) {
  const { go, filtersOpen, setFiltersOpen } = useNav();
  const [allTags, setAllTags] = useState(false);
  const [tagFilter, setTagFilter] = useState('');
  const set = (change: Partial<LibraryQuery>) => go(href(withChange(query, change)));

  // Search: local state + debounce, synced back when the URL changes elsewhere.
  const [q, setQ] = useState(query.q);
  const lastSent = useRef(query.q);
  useEffect(() => {
    if (query.q !== lastSent.current) { setQ(query.q); lastSent.current = query.q; }
  }, [query.q]);
  useEffect(() => {
    if (q === lastSent.current) return;
    const t = setTimeout(() => { lastSent.current = q; set({ q }); }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const durIndex = query.maxHours == null ? DURATION_STEPS.length : DURATION_STEPS.indexOf(query.maxHours as (typeof DURATION_STEPS)[number]);
  const tags = tagUniverse.filter(([t, n]) => !HIDDEN_TAGS.has(t) && n >= 5).map(([t]) => t);
  const needle = tagFilter.trim().toLowerCase();
  let shownTags = allTags ? tags.filter((t) => !needle || t.toLowerCase().includes(needle)) : tags.slice(0, TOP_TAGS);
  shownTags = [...new Set([...query.tags, ...shownTags])];
  const sortedOwners = [me, ...owners.filter((o) => o !== me)];
  const searchId = useId();

  // On mobile the panel is a modal drawer: focus moves in, Escape closes, focus returns, page doesn't scroll.
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!filtersOpen) return;
    const opener = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>('input, button')?.focus();
    document.body.classList.add('no-scroll');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setFiltersOpen(false); return; }
      if (e.key !== 'Tab' || !panel) return;
      const f = [...panel.querySelectorAll<HTMLElement>('input, button:not(:disabled), select, a[href]')].filter((el) => el.offsetParent);
      if (!f.length) return;
      const [a, z] = [f[0], f[f.length - 1]];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('no-scroll');
      opener?.focus();
    };
  }, [filtersOpen, setFiltersOpen]);

  return (
    <aside ref={panelRef} className="filters" data-open={filtersOpen || undefined} aria-label="Filtros"
      {...(filtersOpen ? { role: 'dialog', 'aria-modal': true } : {})}>
      <div className="filters__head">
        <h2 id="filters-title">Filtros</h2>
        <button type="button" className="icon-btn filters__close" onClick={() => setFiltersOpen(false)} aria-label="Cerrar filtros">✕</button>
      </div>

      <div className="search">
        <label htmlFor={searchId} className="sr-only">Buscar juego o desarrollador</label>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input id={searchId} type="search" value={q} maxLength={100} placeholder="Buscar juego o desarrollador…" autoComplete="off"
          onChange={(e) => setQ(e.target.value)} />
      </div>

      <Group title="Estado">
        <Chips values={PLAY_STATUSES} selected={query.status} counts={facets.status} label={(v) => STATUS_LABEL[v]}
          onToggle={(v) => set({ status: toggle(query.status, v) })} />
      </Group>

      <Group title="Tipo de juego">
        <Chips values={GENRES.filter((g) => facets.genres[g] || query.genres.includes(g))} selected={query.genres} counts={facets.genres}
          onToggle={(v) => set({ genres: toggle(query.genres, v) })} />
      </Group>

      <Group title="Modo de juego" hint="Se combinan: deben cumplir todos los elegidos">
        <Chips values={PLAY_MODES} selected={query.modes} counts={facets.modes}
          onToggle={(v) => set({ modes: toggle(query.modes, v) })} />
      </Group>

      <Group title="Etiquetas" hint="Se combinan: deben tener todas"
        action={<button type="button" className="link-btn" onClick={() => setAllTags(!allTags)} aria-expanded={allTags}>
          {allTags ? 'ver menos' : `ver todas (${tags.length})`}</button>}>
        {allTags && (
          <input className="input input--sm" type="search" placeholder="Filtrar etiquetas…" value={tagFilter} maxLength={40}
            onChange={(e) => setTagFilter(e.target.value)} aria-label="Filtrar etiquetas" />
        )}
        <Chips values={shownTags} selected={query.tags} counts={facets.tags} hideZero
          onToggle={(v) => set({ tags: toggle(query.tags, v) })} />
      </Group>

      <Group title="Duración de la historia">
        <div className="range">
          <input type="range" min={0} max={DURATION_STEPS.length} value={durIndex} aria-label="Duración máxima de la historia"
            aria-valuetext={durIndex === DURATION_STEPS.length ? 'Cualquiera' : `Hasta ${DURATION_STEPS[durIndex]} horas`}
            onChange={(e) => { const i = Number(e.target.value); set({ maxHours: i >= DURATION_STEPS.length ? null : DURATION_STEPS[i] }); }} />
          <output>{durIndex === DURATION_STEPS.length ? 'Cualquiera' : `≤ ${DURATION_STEPS[durIndex]} h`}</output>
        </div>
        <label className="check">
          <input type="checkbox" checked={query.onlyKnownDuration} onChange={(e) => set({ onlyKnownDuration: e.target.checked })} />
          Solo con duración conocida
        </label>
      </Group>

      <Group title="Puntaje mínimo">
        <div className="range">
          <input type="range" min={0} max={95} step={5} value={query.minScore} aria-label="Puntaje mínimo"
            onChange={(e) => set({ minScore: Number(e.target.value) })} />
          <output>{query.minScore ? `${query.minScore}+` : 'Cualquiera'}</output>
        </div>
      </Group>

      <Group title="Popularidad">
        <select className="input" value={query.minReviews} aria-label="Cantidad mínima de reseñas"
          onChange={(e) => set({ minReviews: Number(e.target.value) })}>
          {MIN_REVIEW_STEPS.map((n) => (
            <option key={n} value={n}>{n === 0 ? 'Cualquier cantidad de reseñas' : `Al menos ${formatInt(n)} reseñas`}</option>
          ))}
        </select>
      </Group>

      <Group title="De quién es">
        <Chips values={sortedOwners} selected={query.owners} counts={facets.owners} label={(o) => (o === me ? 'Vos' : o)}
          onToggle={(v) => set({ owners: toggle(query.owners, v) })} />
      </Group>

      <Group>
        <label className="check">
          <input type="checkbox" checked={query.includeNonGames} onChange={(e) => set({ includeNonGames: e.target.checked })} />
          Incluir betas, demos y herramientas
        </label>
      </Group>

      <div className="filters__foot">
        <button type="button" className="btn btn--ghost" onClick={() => { setQ(''); lastSent.current = ''; go(href({ ...DEFAULT_QUERY, view: query.view })); }}>
          Limpiar filtros
        </button>
        <button type="button" className="btn btn--primary filters__done" onClick={() => setFiltersOpen(false)}>Ver resultados</button>
      </div>
    </aside>
  );
}

function Group({ title, hint, action, children }: { title?: string; hint?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="group">
      {title && <h3 className="group__title">{title}{action}</h3>}
      {hint && <p className="group__hint">{hint}</p>}
      {children}
    </section>
  );
}

function Chips<T extends string>({ values, selected, counts, label, onToggle, hideZero }: {
  values: readonly T[]; selected: readonly T[]; counts: Record<string, number>;
  label?: (v: T) => string; onToggle: (v: T) => void; hideZero?: boolean;
}) {
  const visible = hideZero ? values.filter((v) => counts[v] || selected.includes(v)) : values;
  if (!visible.length) return <p className="muted small">Sin opciones con los filtros actuales.</p>;
  return (
    <div className="chips">
      {visible.map((v) => {
        const on = selected.includes(v);
        const n = counts[v] ?? 0;
        return (
          <button key={v} type="button" className="chip" aria-pressed={on} disabled={!on && n === 0} onClick={() => onToggle(v)}>
            {label ? label(v) : v}<span className="chip__n">{formatInt(n)}</span>
          </button>
        );
      })}
    </div>
  );
}
