/**
 * URL ⇄ LibraryQuery. The URL is the single source of truth for filters, so
 * every state is shareable, bookmarkable and works with back/forward.
 * All input is untrusted: validated with allowlists and hard caps.
 */
import { z } from 'zod';
import { PLAY_MODES, PLAY_STATUSES } from '@/domain/game';
import {
  DEFAULT_LIMIT, DEFAULT_QUERY, DURATION_STEPS, type LibraryQuery, MAX_LIMIT, MIN_REVIEW_STEPS, SORT_KEYS, VIEW_IDS,
} from '@/domain/library-query';

export type RawParams = Record<string, string | string[] | undefined>;

const MAX_ITEMS = 20;
const text = (max: number) => z.string().trim().max(max);
const list = <T extends z.ZodTypeAny>(item: T) =>
  z.preprocess((v) => (v == null ? [] : Array.isArray(v) ? v : [v]), z.array(z.unknown()))
    .transform((arr) => arr.slice(0, MAX_ITEMS).flatMap((x) => {
      const r = item.safeParse(x);
      return r.success ? [r.data as z.infer<T>] : [];
    }))
    .transform((arr) => [...new Set(arr)]);
const first = (v: unknown) => (Array.isArray(v) ? v[0] : v);
const oneOf = <T extends readonly (string | number)[]>(values: T, fallback: T[number] | null) =>
  z.preprocess(first, z.unknown()).transform((v) => {
    const found = values.find((x) => String(x) === v);
    return (found ?? fallback) as T[number] | null;
  });

const ParamsSchema = z.object({
  v: oneOf(VIEW_IDS, DEFAULT_QUERY.view),
  q: z.preprocess(first, z.unknown()).transform((s) => (typeof s === 'string' ? s.trim().slice(0, 100) : '')),
  st: list(z.enum(PLAY_STATUSES)),
  g: list(text(40).min(1)),
  m: list(z.enum(PLAY_MODES)),
  t: list(text(80).min(1)),
  o: list(text(64).min(1)),
  h: oneOf(DURATION_STEPS, null),
  hk: z.preprocess(first, z.unknown()).transform((v) => v === '1'),
  s: z.preprocess(first, z.unknown()).transform((v) => {
    const n = Number(v);
    return Number.isInteger(n) && n >= 0 && n <= 95 && n % 5 === 0 ? n : 0;
  }),
  r: oneOf(MIN_REVIEW_STEPS, DEFAULT_QUERY.minReviews as (typeof MIN_REVIEW_STEPS)[number]),
  x: z.preprocess(first, z.unknown()).transform((v) => v === '1'),
  sort: oneOf(SORT_KEYS, null),
  n: z.preprocess(first, z.unknown()).transform((v) => {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? Math.min(n, MAX_LIMIT) : DEFAULT_LIMIT;
  }),
});

export function parseQuery(params: RawParams): LibraryQuery {
  const p = ParamsSchema.parse(params);
  return {
    view: p.v ?? DEFAULT_QUERY.view,
    q: p.q,
    status: p.st,
    genres: p.g,
    modes: p.m,
    tags: p.t,
    owners: p.o,
    maxHours: p.h,
    onlyKnownDuration: p.hk,
    minScore: p.s,
    minReviews: p.r ?? DEFAULT_QUERY.minReviews,
    includeNonGames: p.x,
    sort: p.sort,
    limit: p.n,
  };
}

/** Serializes only what differs from the defaults, for short, clean URLs. */
export function toSearchParams(q: LibraryQuery): URLSearchParams {
  const sp = new URLSearchParams();
  const d = DEFAULT_QUERY;
  if (q.view !== d.view) sp.set('v', q.view);
  if (q.q) sp.set('q', q.q);
  q.status.forEach((x) => sp.append('st', x));
  q.genres.forEach((x) => sp.append('g', x));
  q.modes.forEach((x) => sp.append('m', x));
  q.tags.forEach((x) => sp.append('t', x));
  q.owners.forEach((x) => sp.append('o', x));
  if (q.maxHours != null) sp.set('h', String(q.maxHours));
  if (q.onlyKnownDuration) sp.set('hk', '1');
  if (q.minScore) sp.set('s', String(q.minScore));
  if (q.minReviews !== d.minReviews) sp.set('r', String(q.minReviews));
  if (q.includeNonGames) sp.set('x', '1');
  if (q.sort) sp.set('sort', q.sort);
  if (q.limit !== d.limit) sp.set('n', String(q.limit));
  return sp;
}

export function href(q: LibraryQuery): string {
  const s = toSearchParams(q).toString();
  // Relative to the current page (/p/<ids>): only the query changes.
  return s ? `?${s}` : '?';
}

/** Changing any filter resets paging. */
export function withChange(q: LibraryQuery, change: Partial<LibraryQuery>): LibraryQuery {
  return { ...q, ...change, limit: 'limit' in change ? change.limit! : DEFAULT_LIMIT };
}

export function toggle<T>(arr: readonly T[], v: T): T[] {
  return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
}
