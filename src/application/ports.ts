/**
 * Ports: what the application needs from the outside world.
 * Infrastructure provides adapters; use cases depend only on these interfaces.
 */
import type { Achievements } from '@/domain/game';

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

export interface CriticInfo {
  metacritic: number | null;
  genres: string[];
}

/** Slow, rate-limited source: only asked about apps it has not seen yet. */
export interface CriticSource {
  info(appId: number): Promise<CriticInfo | null>;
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
