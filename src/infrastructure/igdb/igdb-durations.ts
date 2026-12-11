/**
 * Game durations from IGDB (Twitch's game database, official API): "time to beat"
 * per game, found through each game's Steam appId. Many games per request, so a
 * whole library costs a handful of calls.
 */
import { z } from 'zod';
import type { DurationSource } from '@/application/ports';
import type { Duration } from '@/domain/game';
import { getJson } from '../http/http-client';

const API = 'https://api.igdb.com/v4/';
const STEAM_SOURCE = 1;
const CHUNK = 500;

const TokenSchema = z.object({ access_token: z.string().min(10).max(200), expires_in: z.number() });
const ExternalSchema = z.array(z.object({ game: z.number().int().positive().optional(), uid: z.string().max(20).optional() }));
const TimesSchema = z.array(z.object({
  game_id: z.number().int().positive().optional(),
  hastily: z.number().nonnegative().optional(),
  normally: z.number().nonnegative().optional(),
  completely: z.number().nonnegative().optional(),
}));

const hours = (seconds?: number) => (seconds ? Math.round((seconds / 3600) * 2) / 2 || 0.5 : null);

export class IgdbDurations implements DurationSource {
  private token: { value: string; until: number } | null = null;
  /** IGDB renamed external_games.category → external_game_source; older field kept as a fallback. */
  private sourceField: 'external_game_source' | 'category' = 'external_game_source';

  constructor(private readonly clientId: string, private readonly clientSecret: string) {}

  private async auth(): Promise<string> {
    if (this.token && Date.now() < this.token.until) return this.token.value;
    const body = new URLSearchParams({ client_id: this.clientId, client_secret: this.clientSecret, grant_type: 'client_credentials' });
    const r = await getJson('https://id.twitch.tv/oauth2/token', TokenSchema, {
      method: 'POST', body: body.toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, retries: 1,
    });
    if (!r) throw new Error('IGDB: sin token');
    this.token = { value: r.access_token, until: Date.now() + (r.expires_in - 3600) * 1000 };
    return r.access_token;
  }

  private async query<S extends z.ZodTypeAny>(endpoint: string, body: string, schema: S): Promise<z.infer<S>> {
    const token = await this.auth();
    const r = await getJson(API + endpoint, schema, {
      method: 'POST', body, retries: 1, timeoutMs: 10_000,
      headers: { 'Client-ID': this.clientId, Authorization: `Bearer ${token}`, 'Content-Type': 'text/plain' },
    });
    return (r ?? []) as z.infer<S>;
  }

  private async gamesFor(appIds: readonly number[]): Promise<Map<number, number>> {
    const uids = appIds.map((id) => `"${id}"`).join(',');
    const body = (field: string) => `fields game,uid; where ${field} = ${STEAM_SOURCE} & uid = (${uids}); limit ${CHUNK};`;
    let rows;
    try {
      rows = await this.query('external_games', body(this.sourceField), ExternalSchema);
    } catch (err) {
      if (this.sourceField === 'category' || !String((err as Error).message).includes('HTTP 400')) throw err;
      this.sourceField = 'category';
      rows = await this.query('external_games', body(this.sourceField), ExternalSchema);
    }
    const out = new Map<number, number>(); // igdb game → steam appId
    for (const r of rows) {
      const appId = Number(r.uid);
      if (r.game && Number.isInteger(appId) && !out.has(r.game)) out.set(r.game, appId);
    }
    return out;
  }

  async durations(appIds: readonly number[]): Promise<Record<string, Duration>> {
    const out: Record<string, Duration> = {};
    const ids = appIds.filter((id) => Number.isInteger(id) && id > 0);
    for (let i = 0; i < ids.length; i += CHUNK) {
      const games = await this.gamesFor(ids.slice(i, i + CHUNK));
      if (!games.size) continue;
      const times = await this.query('game_time_to_beats',
        `fields game_id,hastily,normally,completely; where game_id = (${[...games.keys()].join(',')}); limit ${CHUNK};`, TimesSchema);
      for (const t of times) {
        const appId = t.game_id ? games.get(t.game_id) : undefined;
        if (!appId) continue;
        const d: Duration = { rushed: hours(t.hastily), main: hours(t.normally), completionist: hours(t.completely) };
        if (d.main ?? d.rushed ?? d.completionist) out[String(appId)] = d;
      }
    }
    return out;
  }
}
