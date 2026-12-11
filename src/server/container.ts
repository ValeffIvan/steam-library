/**
 * Composition root for the web app (server only). Wires ports to adapters.
 * The Steam key is read only here, on the server; it never reaches the browser.
 */
import 'server-only';
import { after } from 'next/server';
import { browseLibrary } from '@/application/browse-library';
import { applyDetails } from '@/application/build-snapshot';
import { loadLiveSnapshot, resolveProfileInput } from '@/application/live-library';
import type { Defer, KeyValueStore } from '@/application/ports';
import type { LibrarySnapshot } from '@/domain/game';
import type { LibraryQuery } from '@/domain/library-query';
import { TtlCache } from '@/infrastructure/cache/ttl-cache';
import { SteamAppDetails, SteamPlayerCount } from '@/infrastructure/steam/app-details';
import { CachedAppInfo } from '@/infrastructure/steam/cached-app-info';
import { loadIgdb, loadSteamKey } from '@/infrastructure/config';
import { CachedDurations, noDurations } from '@/infrastructure/igdb/cached-durations';
import { IgdbDurations } from '@/infrastructure/igdb/igdb-durations';
import { MemoryKV } from '@/infrastructure/kv/memory-kv';
import { UpstashKV } from '@/infrastructure/kv/upstash-kv';
import { CachedStoreCatalog } from '@/infrastructure/steam/cached-store-catalog';
import { PersistentSteamAccount } from '@/infrastructure/steam/persistent-steam-account';
import { SteamStoreCatalog } from '@/infrastructure/steam/store-catalog';
import { SteamWebApi } from '@/infrastructure/steam/steam-web-api';

// Redis when configured (Vercel → Storage → Upstash sets these), memory otherwise.
function createKV(): KeyValueStore {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? new UpstashKV(url, token) : new MemoryKV();
}

const kv = createKV();
// Background refreshes run after the response is sent; failures are only logged.
const defer: Defer = (task) => after(() => task().catch((err: unknown) => console.error('refresh failed', (err as Error).name)));

let steam: PersistentSteamAccount | null = null;
function steamApi(): PersistentSteamAccount {
  if (!steam) {
    const key = loadSteamKey();
    if (!key) throw new Error('Falta STEAM_API_KEY en el servidor.');
    steam = new PersistentSteamAccount(new SteamWebApi(key), kv, defer);
  }
  return steam;
}

const store = new CachedStoreCatalog(new SteamStoreCatalog(), kv, defer);
const igdb = loadIgdb();
// Optional: game durations only when IGDB (Twitch) credentials are configured.
const durations = igdb ? new CachedDurations(new IgdbDurations(igdb.clientId, igdb.clientSecret), kv, defer) : noDurations;
const appInfo = new CachedAppInfo(new SteamAppDetails(), new SteamPlayerCount(), kv, defer);
// Built libraries stay in memory briefly so filter changes are instant.
type Built = { snap: LibrarySnapshot; version: number };
const libraries = new TtlCache<string, Built>(300, 5 * 60 * 1000);

export const library = {
  resolve: (input: string) => resolveProfileInput(steamApi(), input),
  browse: async (steamIds: readonly string[], query: LibraryQuery) => {
    const built = await libraries.getOrLoad(steamIds.join('-'), async () => {
      const version = appInfo.version;
      return { snap: await loadLiveSnapshot({ steam: steamApi(), store, appInfo, durations }, steamIds), version };
    });
    // Metacritic found since (in the background or by opening a game): show it now.
    if (built.version !== appInfo.version) {
      built.version = appInfo.version;
      const details = await appInfo.known(built.snap.games.map((g) => g.appId));
      built.snap = applyDetails(built.snap, details);
    }
    // Keeps filling in Metacritic while people browse (one batch at a time, each game only once).
    appInfo.warm(built.snap.games.filter((g) => !g.isNonGame && g.metacritic == null)
      .sort((a, b) => b.reviewCount - a.reviewCount).map((g) => g.appId));
    return browseLibrary(built.snap, query);
  },
};

/** The game panel: shared details (live lookup if nobody asked before) + players right now. */
export const games = {
  info: (appId: number) => appInfo.game(appId),
};
