'use client';
import { useEffect, useRef, useState } from 'react';
import type { LibraryQuery } from '@/domain/library-query';
import { href, withChange } from '../query-params';
import { useNav } from './navigation';

/** Always visible: local state + debounce, synced back when the URL changes elsewhere. */
export function SearchBox({ query }: { query: LibraryQuery }) {
  const { go } = useNav();
  const [q, setQ] = useState(query.q);
  const lastSent = useRef(query.q);
  useEffect(() => {
    if (query.q !== lastSent.current) { setQ(query.q); lastSent.current = query.q; }
  }, [query.q]);
  useEffect(() => {
    if (q === lastSent.current) return;
    const t = setTimeout(() => { lastSent.current = q; go(href(withChange(query, { q }))); }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  return (
    <div className="search toolbar__search">
      <label htmlFor="search" className="sr-only">Buscar juego o desarrollador</label>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input id="search" type="search" value={q} maxLength={100} placeholder="Buscar juego o desarrollador…" autoComplete="off"
        onChange={(e) => setQ(e.target.value)} />
    </div>
  );
}
