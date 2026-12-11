/**
 * Composition root for the web app (server only). Wires ports to adapters.
 * The Steam key is read only here, on the server; it never reaches the browser.
 */
import 'server-only';
import { after } from 'next/server';
import { browseLibrary } from '@/application/browse-library';
import { loadLiveSnapshot, resolveProfileInput } from '@/application/live-library';
import type { Defer, KeyValueStore } from '@/application/ports';
import type { LibrarySnapshot } from '@/domain/game';
import type { LibraryQuery } from '@/domain/library-query';
import { TtlCache } from '@/infrastructure/cache/ttl-cache';
import { SteamAppDetails, SteamPlayerCount } from '@/infrastructure/steam/app-details';
import { CachedAppInfo } from '@/infrastructure/steam/cached-app-info';
import { loadSteamKey } from '@/infrastructure/config';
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
const appInfo = new CachedAppInfo(new SteamAppDetails(), new SteamPlayerCount(), kv, defer);
// Built libraries stay in memory briefly so filter changes are instant.
const libraries = new TtlCache<string, LibrarySnapshot>(300, 5 * 60 * 1000);

export const library = {
  resolve: (input: string) => resolveProfileInput(steamApi(), input),
  browse: async (steamIds: readonly string[], query: LibraryQuery) => {
    const snap = await libraries.getOrLoad(steamIds.join('-'), () =>
      loadLiveSnapshot({ steam: steamApi(), store, appInfo }, steamIds));
    return browseLibrary(snap, query);
  },
};

/** The game panel: shared details (live lookup if nobody asked before) + players right now. */
export const games = {
  info: (appId: number) => appInfo.game(appId),
};
