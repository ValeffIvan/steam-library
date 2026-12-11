import type { Defer, KeyValueStore, OwnedGame, Profile, SteamAccountSource } from '@/application/ports';
import type { Achievements } from '@/domain/game';
import { TtlCache } from '../cache/ttl-cache';

const MIN = 60;
const DAY = 24 * 60 * MIN;
/** Owned games younger than this are used as-is; older ones are shown and refreshed in the background. */
const OWNED_FRESH_MS = 15 * 60 * 1000;

type Stamped<T> = { at: number; v: T };
type AchEntry = { lp: number; a: Achievements | null };

/**
 * Remembers everything fetched from Steam so returning visitors load instantly
 * and Steam is only asked for what changed:
 * - Owned games: stale-while-revalidate (show saved list, refresh after the response).
 * - Achievements: per game, re-fetched only if you played it since (lastPlayed changed).
 * - Profiles: names and vanity → SteamID, for a day.
 */
export class PersistentSteamAccount implements SteamAccountSource {
  private readonly mem = new TtlCache<string, Profile[]>(5_000, 60 * 60 * 1000);

  constructor(private readonly inner: SteamAccountSource, private readonly kv: KeyValueStore, private readonly defer: Defer) {}

  resolveProfiles(refs: readonly string[]): Promise<Profile[]> {
    const key = `prof:${refs.map((r) => r.trim().toLowerCase()).join(',')}`;
    return this.mem.getOrLoad(key, async () => {
      const saved = await this.kv.get<Profile[]>(key);
      if (saved?.length) return saved;
      const fresh = await this.inner.resolveProfiles(refs);
      await this.kv.set(key, fresh, DAY);
      return fresh;
    });
  }

  async ownedGames(steamId: string): Promise<OwnedGame[] | null> {
    const key = `owned:${steamId}`;
    const saved = await this.kv.get<Stamped<OwnedGame[] | null>>(key);
    const refresh = async () => {
      const v = await this.inner.ownedGames(steamId);
      await this.kv.set(key, { at: Date.now(), v }, 60 * DAY);
      return v;
    };
    if (!saved) return refresh();
    if (Date.now() - saved.at > OWNED_FRESH_MS) this.defer(refresh);
    return saved.v;
  }

  async achievements(steamId: string, games: ReadonlyArray<{ appId: number; lastPlayed: number }>) {
    const key = `ach:${steamId}`;
    const saved = await this.kv.hgetAll<AchEntry>(key);
    const out: Record<string, Achievements | null> = {};
    const stale: Array<{ appId: number; lastPlayed: number }> = [];
    for (const g of games) {
      const e = saved[String(g.appId)];
      if (e && e.lp === g.lastPlayed) out[String(g.appId)] = e.a;
      else stale.push(g);
    }
    if (stale.length) {
      const fetched = await this.inner.achievements(steamId, stale);
      const entries: Record<string, AchEntry> = {};
      for (const g of stale) {
        const a = fetched[String(g.appId)] ?? null;
        out[String(g.appId)] = a;
        entries[String(g.appId)] = { lp: g.lastPlayed, a };
      }
      await this.kv.hsetMany(key, entries, 90 * DAY);
    }
    return out;
  }
}
