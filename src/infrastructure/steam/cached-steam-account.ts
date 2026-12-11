import type { OwnedGame, Profile, SteamAccountSource } from '@/application/ports';
import { TtlCache } from '../cache/ttl-cache';

const HOUR = 60 * 60 * 1000;
type Ach = { unlocked: number; total: number } | null;

/**
 * Cuts Steam API calls to the minimum:
 * - Achievements are keyed by (player, game, last time played): they can only
 *   change when you play, so an unchanged game is never asked again.
 * - Profiles (name, vanity → id) change rarely: cached for hours.
 * - Owned games: a few minutes, so new purchases and playtime show up soon.
 */
export class CachedSteamAccount implements SteamAccountSource {
  private readonly ach = new TtlCache<string, Ach>(200_000, 7 * 24 * HOUR);
  private readonly profiles = new TtlCache<string, Profile[]>(5_000, 6 * HOUR);
  private readonly owned = new TtlCache<string, OwnedGame[] | null>(2_000, 10 * 60 * 1000);

  constructor(private readonly inner: SteamAccountSource) {}

  resolveProfiles(refs: readonly string[]): Promise<Profile[]> {
    return this.profiles.getOrLoad(refs.join('\n'), () => this.inner.resolveProfiles(refs));
  }

  ownedGames(steamId: string): Promise<OwnedGame[] | null> {
    return this.owned.getOrLoad(steamId, () => this.inner.ownedGames(steamId));
  }

  achievements(steamId: string, appId: number, lastPlayed: number): Promise<Ach> {
    return this.ach.getOrLoad(`${steamId}:${appId}:${lastPlayed}`, () => this.inner.achievements(steamId, appId, lastPlayed));
  }
}
