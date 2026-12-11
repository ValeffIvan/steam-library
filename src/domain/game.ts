/**
 * Domain entities. Pure TypeScript: no framework, no I/O.
 */

export const PLAY_STATUSES = ['new', 'tried', 'played', 'platinum'] as const;
export type PlayStatus = (typeof PLAY_STATUSES)[number];

export const PLAY_MODES = [
  'Un jugador',
  'Cooperativo',
  'Co-op online',
  'Pantalla compartida',
  'Multijugador',
  'MMO',
] as const;
export type PlayMode = (typeof PLAY_MODES)[number];

export const GENRES = [
  'Acción',
  'Aventura',
  'Rol',
  'Estrategia',
  'Simuladores',
  'Casual',
  'Indie',
  'Deportes',
  'Carreras',
  'Multijugador masivo',
] as const;
export type Genre = (typeof GENRES)[number];

export interface Achievements {
  readonly unlocked: number;
  readonly total: number;
}

/** Hours to finish (IGDB "time to beat"). Any of them may be unknown. */
export interface Duration {
  readonly rushed: number | null;
  readonly main: number | null;
  readonly completionist: number | null;
}

export interface Game {
  readonly appId: number;
  readonly name: string;
  readonly owners: readonly string[];
  /** Minutes the library owner ("me") played it. */
  readonly playtimeMinutes: number;
  /** Unix seconds, 0 if never. */
  readonly lastPlayed: number;
  readonly steamPercent: number | null;
  readonly reviewCount: number;
  readonly reviewLabel: string | null;
  /** Known only once someone looked the game up (shared cache); null until then. */
  readonly metacritic: number | null;
  /** Combined 0–100 score, null when there is no review data at all. */
  readonly score: number | null;
  readonly tags: readonly string[];
  readonly genres: readonly Genre[];
  readonly modes: readonly PlayMode[];
  readonly year: number | null;
  readonly description: string;
  readonly developers: string;
  /** Betas, demos, test servers, tools, soundtracks… */
  readonly isNonGame: boolean;
  readonly imageUrl: string | null;
  readonly achievements: Achievements | null;
  readonly duration: Duration | null;
  readonly status: PlayStatus;
}

export interface LibrarySnapshot {
  readonly generatedAt: string;
  readonly me: string;
  readonly owners: readonly string[];
  readonly games: readonly Game[];
  /** Profiles that were requested but have a private game list. */
  readonly hiddenProfiles?: readonly string[];
}

export const MINUTES_TRIED = 15;
export const MINUTES_PLAYED = 120;

export function isPlatinum(a: Achievements | null): boolean {
  return !!a && a.total > 0 && a.unlocked >= a.total;
}

export function achievementRatio(a: Achievements | null): number | null {
  return a && a.total > 0 ? a.unlocked / a.total : null;
}

export function derivePlayStatus(playtimeMinutes: number, achievements: Achievements | null): PlayStatus {
  if (isPlatinum(achievements)) return 'platinum';
  if (playtimeMinutes >= MINUTES_PLAYED) return 'played';
  if (playtimeMinutes >= MINUTES_TRIED) return 'tried';
  return 'new';
}

export function isPending(g: Pick<Game, 'status'>): boolean {
  return g.status === 'new' || g.status === 'tried';
}
