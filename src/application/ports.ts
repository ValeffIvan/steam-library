/**
 * Ports: what the application needs from the outside world.
 * Infrastructure provides adapters; use cases depend only on these interfaces.
 */
import type { Achievements, Duration } from '@/domain/game';

export interface OwnedGame {
  appId: number;
  name: string;
  playtimeMinutes: number;
  lastPlayed: number;
}

export interface Profile {
  steamId: string;
  name: string;
}

/** Steam Web API (needs a key). */
export interface SteamAccountSource {
  resolveProfiles(profileRefs: readonly string[]): Promise<Profile[]>;
  /** null when the profile's game list is private. */
  ownedGames(steamId: string): Promise<OwnedGame[] | null>;
  /**
   * Achievements for several games (appId → result; null when the game has none
   * or stats are private). `lastPlayed` only changes when you play, so caches
   * can skip games that weren't played since they were last fetched.
   */
  achievements(steamId: string, games: ReadonlyArray<{ appId: number; lastPlayed: number }>): Promise<Record<string, Achievements | null>>;
}

export interface StoreItem {
  appId: number;
  name: string | null;
  type: number;
  visible: boolean;
  percentPositive: number | null;
  reviewCount: number;
  reviewLabel: string | null;
  tagIds: number[];
  playerCategoryIds: number[];
  releaseYear: number | null;
  description: string;
  developers: string[];
  imageUrl: string | null;
}

/** Public store data (no key). */
export interface StoreCatalogSource {
  items(appIds: readonly number[]): Promise<StoreItem[]>;
  tagNames(): Promise<Record<number, string>>;
}

/** Per-game store page data that Steam only gives one app at a time. */
export interface AppDetails {
  metacritic: number | null;
  metacriticUrl: string | null;
  genres: string[];
  price: string | null;
  isFree: boolean;
  releaseDate: string | null;
  website: string | null;
}

/** Steam's per-app endpoint: slow and rate limited (~1 request every 1.5 s). */
export interface AppDetailsSource {
  /** null when the app has no store page. Throws when Steam is rate limiting. */
  details(appId: number): Promise<AppDetails | null>;
}

export interface PlayerCountSource {
  /** People playing right now; null when unknown. */
  currentPlayers(appId: number): Promise<number | null>;
}

/**
 * Shared, persistent knowledge about apps (same for every visitor). Reading what
 * is already known is cheap; unknown apps are looked up slowly in the background.
 */
export interface AppInfo {
  known(appIds: readonly number[]): Promise<Record<string, AppDetails>>;
  /** Looks up some of these (in order) after the response; each one only once ever. */
  warm(appIds: readonly number[]): void;
  /** Changes every time something new is learned (cheap way to know a snapshot is outdated). */
  readonly version: number;
}

/** How long games take, for many apps at once (appId → duration; unknown apps are left out). */
export interface DurationSource {
  durations(appIds: readonly number[]): Promise<Record<string, Duration>>;
}

/** Persistent key-value storage (Redis in production, memory in dev/tests). */
export interface KeyValueStore {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  /** Values of several fields of a hash, in order (null when missing). */
  hgetMany<T>(key: string, fields: readonly string[]): Promise<Array<T | null>>;
  hgetAll<T>(key: string): Promise<Record<string, T>>;
  hsetMany(key: string, entries: Record<string, unknown>, ttlSeconds: number): Promise<void>;
}

/** Runs work after the response is sent (background refresh). */
export type Defer = (task: () => Promise<unknown>) => void;
