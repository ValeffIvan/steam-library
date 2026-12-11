/**
 * Adapter: Steam Web API (keyed, read-only).
 */
import { ProfileNotFoundError } from '@/application/errors';
import type { Achievements } from '@/domain/game';
import { z } from 'zod';
import type { OwnedGame, Profile, SteamAccountSource } from '@/application/ports';
import { getJson } from '../http/http-client';

const API = 'https://api.steampowered.com';
const ACH_CONCURRENCY = 10;
const STEAM_ID = /^7656119\d{10}$/;
const VANITY = /^[A-Za-z0-9_-]{2,32}$/;

const ResolveSchema = z.object({ response: z.object({ success: z.number(), steamid: z.string().optional() }) });
const SummariesSchema = z.object({
  response: z.object({ players: z.array(z.object({ steamid: z.string(), personaname: z.string().max(64) })) }),
});
const OwnedSchema = z.object({
  response: z.object({
    games: z.array(z.object({
      appid: z.number().int().positive(),
      name: z.string().max(300).optional(),
      playtime_forever: z.number().int().nonnegative().default(0),
      rtime_last_played: z.number().int().nonnegative().optional(),
    })).optional(),
  }),
});
const AchievementsSchema = z.object({
  playerstats: z.object({
    achievements: z.array(z.object({ achieved: z.number() })).optional(),
  }).optional(),
});

/** Accepts a profile URL (/profiles/<id> or /id/<vanity>), a SteamID64 or a vanity name. */
export function parseProfileRef(ref: string): { steamId: string } | { vanity: string } | null {
  const s = ref.trim();
  const byId = s.match(/steamcommunity\.com\/profiles\/(\d{17})/) ?? s.match(/^(\d{17})$/);
  if (byId && STEAM_ID.test(byId[1])) return { steamId: byId[1] };
  const byVanity = s.match(/steamcommunity\.com\/id\/([^/?#]+)/);
  const vanity = byVanity ? byVanity[1] : s;
  return VANITY.test(vanity) ? { vanity } : null;
}

export class SteamWebApi implements SteamAccountSource {
  constructor(private readonly key: string) {
    if (!/^[0-9A-F]{32}$/i.test(key)) throw new Error('STEAM_API_KEY inválida (deben ser 32 caracteres hexadecimales).');
  }

  private url(path: string, params: Record<string, string | number>): string {
    const u = new URL(`${API}/${path}`);
    u.searchParams.set('key', this.key);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
    return u.toString();
  }

  async resolveProfiles(refs: readonly string[]): Promise<Profile[]> {
    const ids: string[] = [];
    for (const ref of refs) {
      const p = parseProfileRef(ref);
      if (!p) throw new ProfileNotFoundError(ref);
      if ('steamId' in p) { ids.push(p.steamId); continue; }
      const r = await getJson(this.url('ISteamUser/ResolveVanityURL/v1/', { vanityurl: p.vanity }), ResolveSchema);
      const id = r?.response.steamid;
      if (!id || !STEAM_ID.test(id)) throw new ProfileNotFoundError(p.vanity);
      ids.push(id);
    }
    const unique = [...new Set(ids)];
    const s = await getJson(this.url('ISteamUser/GetPlayerSummaries/v2/', { steamids: unique.join(',') }), SummariesSchema);
    const names = new Map(s?.response.players.map((p) => [p.steamid, p.personaname]) ?? []);
    // A SteamID with no summary doesn't exist.
    const missing = unique.find((id) => !names.has(id));
    if (missing) throw new ProfileNotFoundError(missing);
    return unique.map((steamId) => ({ steamId, name: names.get(steamId)! }));
  }

  async ownedGames(steamId: string): Promise<OwnedGame[] | null> {
    const r = await getJson(this.url('IPlayerService/GetOwnedGames/v1/', {
      steamid: steamId, include_appinfo: 1, include_played_free_games: 1, skip_unvetted_apps: 0, language: 'spanish',
    }), OwnedSchema);
    const games = r?.response.games;
    if (!games) return null;
    return games.map((g) => ({
      appId: g.appid,
      name: g.name ?? String(g.appid),
      playtimeMinutes: g.playtime_forever,
      lastPlayed: g.rtime_last_played ?? 0,
    }));
  }

  async achievements(steamId: string, games: ReadonlyArray<{ appId: number }>): Promise<Record<string, Achievements | null>> {
    const out: Record<string, Achievements | null> = {};
    let next = 0;
    const worker = async () => {
      while (next < games.length) {
        const { appId } = games[next++];
        out[String(appId)] = await this.achievementsOf(steamId, appId).catch(() => null);
      }
    };
    await Promise.all(Array.from({ length: Math.min(ACH_CONCURRENCY, games.length) }, worker));
    return out;
  }

  private async achievementsOf(steamId: string, appId: number): Promise<Achievements | null> {
    // 400 = the game has no stats; 403 here = private stats for that game.
    const r = await getJson(
      this.url('ISteamUserStats/GetPlayerAchievements/v1/', { steamid: steamId, appid: appId }),
      AchievementsSchema,
      { emptyOn: [400, 403, 404, 429, 500], retries: 1 },
    );
    const list = r?.playerstats?.achievements;
    if (!list?.length) return null;
    return { unlocked: list.filter((x) => x.achieved === 1).length, total: list.length };
  }

}
