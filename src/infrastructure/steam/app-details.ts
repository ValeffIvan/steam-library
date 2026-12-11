/**
 * Adapters for Steam's per-app endpoints (no key needed):
 * - store/api/appdetails: Metacritic, genres, price, release date (strictly rate limited).
 * - ISteamUserStats/GetNumberOfCurrentPlayers: people playing right now.
 */
import { z } from 'zod';
import type { AppDetails, AppDetailsSource, PlayerCountSource } from '@/application/ports';
import { getJson } from '../http/http-client';

const SAFE_URL = (host: RegExp) => z.string().max(300).url().refine((u) => {
  try { const url = new URL(u); return url.protocol === 'https:' && host.test(url.hostname); } catch { return false; }
});

const DataSchema = z.object({
  is_free: z.boolean().optional(),
  website: z.string().max(300).nullable().optional(),
  metacritic: z.object({ score: z.number(), url: z.string().max(300).optional() }).optional(),
  genres: z.array(z.object({ description: z.string().max(60) })).optional(),
  price_overview: z.object({ final_formatted: z.string().max(40).optional() }).optional(),
  release_date: z.object({ coming_soon: z.boolean().optional(), date: z.string().max(40).optional() }).optional(),
});
const AppDetailsSchema = z.record(z.string(), z.object({ success: z.boolean(), data: z.unknown().optional() }));
const PlayersSchema = z.object({ response: z.object({ player_count: z.number().int().nonnegative().optional(), result: z.number().optional() }) });

const metacriticUrl = SAFE_URL(/(^|\.)metacritic\.com$/);
const anyHttpsUrl = SAFE_URL(/./);

export class SteamAppDetails implements AppDetailsSource {
  constructor(private readonly language = 'spanish', private readonly country = 'AR') {}

  async details(appId: number): Promise<AppDetails | null> {
    if (!Number.isInteger(appId) || appId <= 0) return null;
    // No retries: a 429 must surface at once (callers stop and try again later).
    const r = await getJson(
      `https://store.steampowered.com/api/appdetails?appids=${appId}&l=${this.language}&cc=${this.country}`,
      AppDetailsSchema,
      { emptyOn: [400, 404], retries: 0, timeoutMs: 8000 },
    );
    const entry = r?.[String(appId)];
    if (!entry?.success) return null;
    const parsed = DataSchema.safeParse(entry.data);
    if (!parsed.success) return null;
    const d = parsed.data;
    return {
      metacritic: d.metacritic?.score ?? null,
      metacriticUrl: metacriticUrl.safeParse(d.metacritic?.url).data ?? null,
      genres: (d.genres ?? []).map((g) => g.description),
      price: d.price_overview?.final_formatted ?? null,
      isFree: d.is_free ?? false,
      releaseDate: d.release_date?.date || null,
      website: anyHttpsUrl.safeParse(d.website).data ?? null,
    };
  }
}

export class SteamPlayerCount implements PlayerCountSource {
  async currentPlayers(appId: number): Promise<number | null> {
    if (!Number.isInteger(appId) || appId <= 0) return null;
    const r = await getJson(
      `https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=${appId}`,
      PlayersSchema,
      { emptyOn: [400, 404], retries: 1, timeoutMs: 8000 },
    );
    return r?.response.result === 1 ? (r.response.player_count ?? null) : null;
  }
}
