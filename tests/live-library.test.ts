import { describe, expect, it } from 'vitest';
import { PrivateLibraryError, TooManyProfilesError } from '@/application/errors';
import { loadLiveSnapshot, resolveProfileInput } from '@/application/live-library';
import type { AppDetails, AppInfo, SteamAccountSource, StoreCatalogSource, StoreItem } from '@/application/ports';
import { TtlCache } from '@/infrastructure/cache/ttl-cache';

const ME = '76561198000000001';
const SIS = '76561198000000002';
const HIDDEN = '76561198000000003';

const steam: SteamAccountSource = {
  resolveProfiles: async (refs) => refs.map((r) => ({ steamId: r.startsWith('7656') ? r : ME, name: r === SIS ? 'Hermana' : r === HIDDEN ? 'Oculto' : 'Yo' })),
  ownedGames: async (id) => (id === HIDDEN ? null : id === ME
    ? [{ appId: 10, name: 'A', playtimeMinutes: 300, lastPlayed: 1 }, { appId: 20, name: 'B', playtimeMinutes: 0, lastPlayed: 0 }]
    : [{ appId: 20, name: 'B', playtimeMinutes: 50, lastPlayed: 1 }, { appId: 30, name: 'C', playtimeMinutes: 0, lastPlayed: 0 }]),
  achievements: async (_id, games) => Object.fromEntries(games.map((g) => [String(g.appId), g.appId === 10 ? { unlocked: 5, total: 5 } : null])),
};
const item = (appId: number): StoreItem => ({
  appId, name: `Game ${appId}`, type: 0, visible: true, percentPositive: 90, reviewCount: 5000, reviewLabel: null,
  tagIds: [], playerCategoryIds: [2], releaseYear: 2020, description: '', developers: [], imageUrl: null,
});
const store: StoreCatalogSource = { items: async (ids) => ids.map(item), tagNames: async () => ({}) };
const details = (metacritic: number | null, genres: string[] = []): AppDetails =>
  ({ metacritic, metacriticUrl: null, genres, price: null, isFree: false, releaseDate: null, website: null });
const warmed: number[][] = [];
const appInfo: AppInfo = { known: async () => ({ 10: details(80, ['Rol']) }), warm: (ids) => { warmed.push([...ids]); }, version: 0 };
const durations = { durations: async () => ({ 10: { rushed: 8, main: 12, completionist: 30 } }) };
const deps = { steam, store, appInfo, durations };

describe('live library', () => {
  it('merges profiles, keeps only my playtime, fetches my achievements', async () => {
    const snap = await loadLiveSnapshot(deps, [ME, SIS, HIDDEN]);
    expect(snap.me).toBe('Yo');
    expect(snap.games).toHaveLength(3);
    const a = snap.games.find((g) => g.appId === 10)!;
    expect(a.status).toBe('platinum');
    expect(a.genres).toEqual(['Rol']);
    expect(snap.games.find((g) => g.appId === 20)!.owners).toEqual(['Yo', 'Hermana']);
    expect(snap.games.find((g) => g.appId === 20)!.playtimeMinutes).toBe(0);
    expect(snap.hiddenProfiles).toEqual(['Oculto']);
    expect(a.metacritic).toBe(80);
    expect(a.duration?.main).toBe(12);
    // Only games nobody looked up yet are queued for Metacritic.
    expect(warmed.at(-1)).toEqual([20, 30]);
  });
  it('fails clearly when your own library is private', async () => {
    await expect(loadLiveSnapshot(deps, [HIDDEN])).rejects.toBeInstanceOf(PrivateLibraryError);
  });
  it('limits how many profiles can be combined', async () => {
    await expect(resolveProfileInput(steam, 'a b c d e f g')).rejects.toBeInstanceOf(TooManyProfilesError);
    expect(await resolveProfileInput(steam, ' \n ')).toEqual([]);
  });
});

describe('TtlCache', () => {
  it('loads once for concurrent callers and evicts the oldest', async () => {
    const c = new TtlCache<string, number>(2, 60_000);
    let calls = 0;
    const load = async () => { calls++; return 1; };
    await Promise.all([c.getOrLoad('a', load), c.getOrLoad('a', load)]);
    expect(calls).toBe(1);
    c.set('b', 2); c.set('c', 3);
    expect(c.get('a')).toBeUndefined();
  });
});

describe('persistence', () => {
  it('asks Steam for achievements only for games played since last time', async () => {
    const { PersistentSteamAccount } = await import('@/infrastructure/steam/persistent-steam-account');
    const { MemoryKV } = await import('@/infrastructure/kv/memory-kv');
    const asked: number[] = [];
    const acct = new PersistentSteamAccount({
      ...steam,
      achievements: async (_id, games) => { asked.push(...games.map((g) => g.appId)); return Object.fromEntries(games.map((g) => [String(g.appId), { unlocked: 1, total: 2 }])); },
    }, new MemoryKV(), () => {});
    await acct.achievements(ME, [{ appId: 10, lastPlayed: 100 }, { appId: 20, lastPlayed: 5 }]);
    const again = await acct.achievements(ME, [{ appId: 10, lastPlayed: 200 }, { appId: 20, lastPlayed: 5 }]);
    expect(asked).toEqual([10, 20, 10]);
    expect(again['20']).toEqual({ unlocked: 1, total: 2 });
  });

  it('serves saved owned games instantly and refreshes stale ones in the background', async () => {
    const { PersistentSteamAccount } = await import('@/infrastructure/steam/persistent-steam-account');
    const { MemoryKV } = await import('@/infrastructure/kv/memory-kv');
    const kv = new MemoryKV();
    await kv.set(`owned:${ME}`, { at: 0, v: [{ appId: 1, name: 'Viejo', playtimeMinutes: 0, lastPlayed: 0 }] }, 3600);
    const deferred: Array<() => Promise<unknown>> = [];
    const acct = new PersistentSteamAccount(steam, kv, (t) => deferred.push(t));
    const games = await acct.ownedGames(ME);
    expect(games?.[0].name).toBe('Viejo');
    expect(deferred).toHaveLength(1);
    await deferred[0]();
    expect((await acct.ownedGames(ME))?.map((g) => g.appId)).toEqual([10, 20]);
  });

  it('shares store data across visitors and only fetches unknown apps', async () => {
    const { CachedStoreCatalog } = await import('@/infrastructure/steam/cached-store-catalog');
    const { MemoryKV } = await import('@/infrastructure/kv/memory-kv');
    const fetched: number[][] = [];
    const cat = new CachedStoreCatalog({ ...store, items: async (ids) => { fetched.push([...ids]); return ids.map(item); } }, new MemoryKV(), () => {});
    await cat.items([1, 2]);
    await cat.items([2, 3]);
    expect(fetched).toEqual([[1, 2], [3]]);
  });
});

describe('SteamStoreCatalog', () => {
  it('skips odd items instead of failing the whole batch', async () => {
    const { SteamStoreCatalog } = await import('@/infrastructure/steam/store-catalog');
    const original = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ response: { store_items: [
      { id: 0, success: 2 },
      { appid: 70, name: 'Half-Life', type: 0, visible: true, reviews: { summary_filtered: { review_count: 5, percent_positive: 95 } } },
      { appid: 'bad' },
    ] } }), { status: 200, headers: { 'Content-Type': 'application/json' } })) as typeof fetch;
    try {
      const items = await new SteamStoreCatalog().items([70, 71]);
      expect(items.map((i) => i.appId)).toEqual([70]);
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe('CachedAppInfo', () => {
  const setup = async (fail = false) => {
    const { CachedAppInfo } = await import('@/infrastructure/steam/cached-app-info');
    const { MemoryKV } = await import('@/infrastructure/kv/memory-kv');
    const asked: number[] = [];
    const source = { details: async (id: number) => { asked.push(id); if (fail) throw new Error('429'); return details(id === 1 ? 90 : null); } };
    const tasks: Array<() => Promise<unknown>> = [];
    const info = new CachedAppInfo(source, { currentPlayers: async () => 1234 }, new MemoryKV(), (t) => { tasks.push(t); });
    const run = async () => { while (tasks.length) await tasks.shift()!(); };
    return { info, asked, run };
  };

  it('looks each app up once, in the background, and shares it', async () => {
    const { info, asked, run } = await setup();
    expect(await info.known([1, 2])).toEqual({});
    info.warm([1, 2]);
    expect(asked).toEqual([]); // nothing before the response
    await run();
    expect(asked).toEqual([1, 2]);
    expect((await info.known([1, 2]))['1'].metacritic).toBe(90);
    info.warm([1, 2]);
    await run();
    expect(asked).toEqual([1, 2]); // already known: no new requests
  });
  it('the game panel uses saved data, or looks it up live', async () => {
    const { info, asked } = await setup();
    const first = await info.game(1);
    expect(first).toMatchObject({ players: 1234, busy: false, details: { metacritic: 90 } });
    await info.game(1);
    expect(asked).toEqual([1]);
  });
  it('stops and reports busy when Steam rate limits', async () => {
    const { info, asked, run } = await setup(true);
    info.warm([1, 2, 3]);
    await run();
    expect(asked).toEqual([1]); // stopped after the first refusal
    expect(await info.game(2)).toMatchObject({ details: null, busy: true });
  });
});

describe('CachedDurations', () => {
  it('asks IGDB only for apps it never saw, and remembers unknown ones too', async () => {
    const { CachedDurations } = await import('@/infrastructure/igdb/cached-durations');
    const { MemoryKV } = await import('@/infrastructure/kv/memory-kv');
    const asked: number[][] = [];
    const inner = { durations: async (ids: readonly number[]) => { asked.push([...ids]); return { 1: { rushed: 5, main: 8, completionist: 20 } }; } };
    const cached = new CachedDurations(inner, new MemoryKV(), () => {});
    expect(await cached.durations([1, 2])).toEqual({ 1: { rushed: 5, main: 8, completionist: 20 } });
    await cached.durations([1, 2, 3]);
    expect(asked).toEqual([[1, 2], [3]]);
  });
});

describe('applyDetails', () => {
  it('adds Metacritic found later and recomputes the score', async () => {
    const { applyDetails } = await import('@/application/build-snapshot');
    const snap = await loadLiveSnapshot(deps, [ME]);
    const b = snap.games.find((g) => g.appId === 20)!;
    expect(b.metacritic).toBeNull();
    const next = applyDetails(snap, { 20: details(95) });
    const b2 = next.games.find((g) => g.appId === 20)!;
    expect(b2.metacritic).toBe(95);
    expect(b2.score).toBeGreaterThan(b.score!);
    expect(applyDetails(next, { 20: details(95) })).toBe(next); // nothing new: same object (caches stay valid)
  });
});

describe('IgdbDurations', () => {
  it('maps Steam appIds to IGDB games and seconds to hours', async () => {
    const { IgdbDurations } = await import('@/infrastructure/igdb/igdb-durations');
    const original = globalThis.fetch;
    const bodies: string[] = [];
    globalThis.fetch = (async (url: URL, init: RequestInit) => {
      bodies.push(String(init.body));
      const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200, headers: { 'Content-Type': 'application/json' } });
      if (url.hostname === 'id.twitch.tv') return json({ access_token: 'token-abcdefghij', expires_in: 5_000_000 });
      if (url.pathname.endsWith('external_games')) return json([{ game: 72, uid: '620' }]);
      return json([{ game_id: 72, hastily: 6 * 3600, normally: 8.4 * 3600, completely: 22 * 3600 }]);
    }) as typeof fetch;
    try {
      const d = await new IgdbDurations('clientid1234', 'secret123456').durations([620, 400]);
      expect(d).toEqual({ 620: { rushed: 6, main: 8.5, completionist: 22 } });
      expect(bodies[1]).toContain('uid = ("620","400")');
      expect(bodies[2]).toContain('game_id = (72)');
    } finally {
      globalThis.fetch = original;
    }
  });
});
