/**
 * Querying the library: views, filters, sorting, facets and paging.
 * Pure and framework-agnostic, so it can run in a server component, a route
 * handler, a worker or a test with no changes.
 */
import { achievementRatio, type Game, type PlayMode, type PlayStatus, isPending } from './game';

export const VIEW_IDS = ['all', 'pick', 'short', 'friends', 'played', 'almost', 'platinum', 'family'] as const;
export type ViewId = (typeof VIEW_IDS)[number];

export const SORT_KEYS = ['score', 'popular', 'critic', 'shortest', 'longest', 'hours', 'recent', 'completion', 'newest', 'name'] as const;
export type SortKey = (typeof SORT_KEYS)[number];

/** Upper bounds (hours) selectable for story length; null = any. */
export const DURATION_STEPS = [3, 8, 15, 30, 50, 80] as const;
export const MIN_REVIEW_STEPS = [0, 200, 2000, 20000, 100000] as const;

export interface LibraryQuery {
  view: ViewId;
  q: string;
  status: PlayStatus[];
  genres: string[];
  modes: PlayMode[];
  tags: string[];
  owners: string[];
  maxHours: number | null;
  onlyKnownDuration: boolean;
  minScore: number;
  minReviews: number;
  includeNonGames: boolean;
  sort: SortKey | null; // null = the view's default
  limit: number;
}

export const DEFAULT_LIMIT = 48;
export const MAX_LIMIT = 600;

export const DEFAULT_QUERY: LibraryQuery = {
  view: 'all',
  q: '',
  status: [],
  genres: [],
  modes: [],
  tags: [],
  owners: [],
  maxHours: null,
  onlyKnownDuration: false,
  minScore: 0,
  minReviews: 2000,
  includeNonGames: false,
  sort: null,
  limit: DEFAULT_LIMIT,
};

interface ViewDef {
  id: ViewId;
  label: string;
  icon: string;
  hint: string;
  defaultSort: SortKey;
  /** Views about your own history ignore the popularity filter. */
  ignoresPopularity?: boolean;
  match: (g: Game, me: string) => boolean;
}

export const VIEWS: readonly ViewDef[] = [
  { id: 'all', label: 'Todos', icon: '📚', hint: 'Toda la biblioteca combinada', defaultSort: 'score', match: () => true },
  { id: 'pick', label: 'Qué jugar', icon: '🎯', hint: 'Pendientes (sin tocar o menos de 2 h), lo mejor arriba', defaultSort: 'score', match: (g) => isPending(g) },
  {
    id: 'short', label: 'Cortos y buenos', icon: '⚡', hint: 'Pendientes que se terminan en 15 h o menos', defaultSort: 'score',
    match: (g) => isPending(g) && g.duration?.main != null && g.duration.main <= 15,
  },
  {
    id: 'friends', label: 'Con amigos', icon: '🤝', hint: 'Cooperativos y multijugador', defaultSort: 'score',
    match: (g) => g.modes.includes('Cooperativo') || g.modes.includes('Multijugador'),
  },
  { id: 'played', label: 'Ya jugados', icon: '✅', hint: 'Lo que jugaste 2 h o más', defaultSort: 'hours', ignoresPopularity: true, match: (g) => g.status === 'played' || g.status === 'platinum' },
  {
    id: 'almost', label: 'Cerca del platino', icon: '🏆', hint: 'Con la mitad o más de los logros', defaultSort: 'completion', ignoresPopularity: true,
    match: (g) => g.status !== 'platinum' && (achievementRatio(g.achievements) ?? 0) >= 0.5,
  },
  { id: 'platinum', label: 'Platinos', icon: '💜', hint: 'Todos los logros desbloqueados', defaultSort: 'hours', ignoresPopularity: true, match: (g) => g.status === 'platinum' },
  { id: 'family', label: 'De la familia', icon: '👪', hint: 'No son tuyos: los tenés por la Familia de Steam', defaultSort: 'score', match: (g, me) => !g.owners.includes(me) },
];

export function viewDef(id: ViewId): ViewDef {
  return VIEWS.find((v) => v.id === id) ?? VIEWS[0];
}

type FacetKey = 'status' | 'genres' | 'modes' | 'tags' | 'owners';

/** Normalizes for accent/case-insensitive search. */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

// Per-game derived data, computed once per snapshot (games are immutable objects).
const searchCache = new WeakMap<Game, string>();
function searchText(g: Game): string {
  let s = searchCache.get(g);
  if (s === undefined) { s = normalize(`${g.name} ${g.developers}`); searchCache.set(g, s); }
  return s;
}
const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

function passes(g: Game, q: LibraryQuery, needle: string, ignoresPopularity: boolean, ignore?: FacetKey): boolean {
  if (needle && !searchText(g).includes(needle)) return false;
  if (ignore !== 'status' && q.status.length && !q.status.includes(g.status)) return false;
  // Within genres/owners: any of (OR). Within modes/tags: all of (AND) — narrowing feels natural there.
  if (ignore !== 'genres' && q.genres.length && !g.genres.some((x) => q.genres.includes(x))) return false;
  if (ignore !== 'owners' && q.owners.length && !g.owners.some((x) => q.owners.includes(x))) return false;
  if (ignore !== 'modes' && q.modes.length && !q.modes.every((x) => g.modes.includes(x))) return false;
  if (ignore !== 'tags' && q.tags.length && !q.tags.every((x) => g.tags.includes(x))) return false;
  const main = g.duration?.main ?? null;
  if ((q.onlyKnownDuration || q.maxHours != null) && main == null) return false;
  if (q.maxHours != null && main != null && main > q.maxHours) return false;
  if (q.minScore > 0 && (g.score == null || g.score < q.minScore)) return false;
  if (!ignoresPopularity && g.reviewCount < q.minReviews) return false;
  return true;
}

type Comparator = (a: Game, b: Game) => number;
const nullsLast = <T,>(pick: (g: Game) => T | null | undefined, dir: 1 | -1, cmp: (x: T, y: T) => number): Comparator =>
  (a, b) => {
    const x = pick(a), y = pick(b);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    return cmp(x, y) * dir;
  };
const num = (x: number, y: number) => x - y;
const byScore = nullsLast((g) => g.score, -1, num);

const SORTS: Record<SortKey, Comparator> = {
  score: byScore,
  popular: nullsLast((g) => g.reviewCount, -1, num),
  critic: nullsLast((g) => g.metacritic, -1, num),
  shortest: nullsLast((g) => g.duration?.main, 1, num),
  longest: nullsLast((g) => g.duration?.main, -1, num),
  hours: nullsLast((g) => g.playtimeMinutes, -1, num),
  recent: nullsLast((g) => g.lastPlayed || null, -1, num),
  completion: nullsLast((g) => achievementRatio(g.achievements), -1, num),
  newest: nullsLast((g) => g.year, -1, num),
  name: nullsLast((g) => g.name, 1, collator.compare),
};

export interface FacetCounts {
  status: Record<string, number>;
  genres: Record<string, number>;
  modes: Record<string, number>;
  tags: Record<string, number>;
  owners: Record<string, number>;
}

export interface LibraryPage {
  items: Game[];
  total: number;
  facets: FacetCounts;
  viewCounts: Record<ViewId, number>;
  sort: SortKey;
}

export function queryLibrary(games: readonly Game[], me: string, q: LibraryQuery): LibraryPage {
  const view = viewDef(q.view);
  const needle = normalize(q.q.trim());
  const { viewCounts, byView } = partition(games, me, q.includeNonGames);
  const inView = byView[view.id];
  const pop = !!view.ignoresPopularity;

  // Facet counts: for each facet, count matches ignoring that facet's own selection
  // (so you can see how many results each extra choice would give).
  const facets: FacetCounts = { status: {}, genres: {}, modes: {}, tags: {}, owners: {} };
  const keys: FacetKey[] = ['status', 'genres', 'modes', 'tags', 'owners'];
  for (const g of inView) {
    for (const k of keys) {
      if (!passes(g, q, needle, pop, k)) continue;
      const values = k === 'status' ? [g.status] : (g[k] as readonly string[]);
      const bucket = facets[k];
      for (const v of values) bucket[v] = (bucket[v] ?? 0) + 1;
    }
  }

  const sort = q.sort ?? view.defaultSort;
  const cmp = SORTS[sort];
  const matched = inView.filter((g) => passes(g, q, needle, pop)).sort((a, b) => cmp(a, b) || byScore(a, b) || a.appId - b.appId);

  return { items: matched.slice(0, q.limit), total: matched.length, facets, viewCounts, sort };
}

/** View membership depends only on the snapshot, so it is computed once per snapshot, not per request. */
type Partition = { visible: readonly Game[]; viewCounts: Record<ViewId, number>; byView: Record<ViewId, Game[]> };
const partitions = new WeakMap<readonly Game[], Map<string, Partition>>();
function partition(games: readonly Game[], me: string, includeNonGames: boolean): Partition {
  let perSnap = partitions.get(games);
  if (!perSnap) { perSnap = new Map(); partitions.set(games, perSnap); }
  const key = `${me}|${includeNonGames}`;
  const hit = perSnap.get(key);
  if (hit) return hit;
  const visible = includeNonGames ? games : games.filter((g) => !g.isNonGame);
  const byView = Object.fromEntries(VIEWS.map((v) => [v.id, [] as Game[]])) as Record<ViewId, Game[]>;
  for (const g of visible) for (const v of VIEWS) if (v.match(g, me)) byView[v.id].push(g);
  const viewCounts = Object.fromEntries(VIEWS.map((v) => [v.id, byView[v.id].length])) as Record<ViewId, number>;
  const p = { visible, viewCounts, byView };
  perSnap.set(key, p);
  return p;
}
