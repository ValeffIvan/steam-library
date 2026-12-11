/**
 * Composition root for the web app (server only). Wires ports to adapters.
 * The Steam key is read only here, on the server; it never reaches the browser.
 */
import 'server-only';
import { browseLibrary } from '@/application/browse-library';
import { loadLiveSnapshot, resolveProfileInput } from '@/application/live-library';
import type { LibrarySnapshot } from '@/domain/game';
import type { LibraryQuery } from '@/domain/library-query';
import { TtlCache } from '@/infrastructure/cache/ttl-cache';
import { catalog } from '@/infrastructure/catalog';
import { loadSteamKey } from '@/infrastructure/config';
import { CachedSteamAccount } from '@/infrastructure/steam/cached-steam-account';
import { CachedStoreCatalog } from '@/infrastructure/steam/cached-store-catalog';
import { SteamStoreCatalog } from '@/infrastructure/steam/store-catalog';
import { SteamWebApi } from '@/infrastructure/steam/steam-web-api';

let steam: CachedSteamAccount | null = null;
function steamApi(): CachedSteamAccount {
  if (!steam) {
    const key = loadSteamKey();
    if (!key) throw new Error('Falta STEAM_API_KEY en el servidor.');
    steam = new CachedSteamAccount(new SteamWebApi(key));
  }
  return steam;
}

const store = new CachedStoreCatalog(new SteamStoreCatalog());
// A library changes slowly; 20 minutes keeps filters instant and Steam calls low.
const libraries = new TtlCache<string, LibrarySnapshot>(300, 20 * 60 * 1000);

export const library = {
  resolve: (input: string) => resolveProfileInput(steamApi(), input),
  browse: async (steamIds: readonly string[], query: LibraryQuery) => {
    const snap = await libraries.getOrLoad(steamIds.join('-'), () =>
      loadLiveSnapshot({ steam: steamApi(), store, catalog }, steamIds));
    return browseLibrary(snap, query);
  },
};
