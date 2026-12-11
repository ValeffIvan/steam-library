/**
 * Ports: what the application needs from the outside world.
 * Infrastructure provides adapters; use cases depend only on these interfaces.
 */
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
   * null when the game has no achievements or stats are private.
   * `lastPlayed` only changes when you play, so caches can key on it.
   */
  achievements(steamId: string, appId: number, lastPlayed: number): Promise<{ unlocked: number; total: number } | null>;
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
