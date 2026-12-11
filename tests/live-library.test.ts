import { describe, expect, it } from 'vitest';
import { PrivateLibraryError, TooManyProfilesError } from '@/application/errors';
import { loadLiveSnapshot, resolveProfileInput } from '@/application/live-library';
import type { SteamAccountSource, StoreCatalogSource, StoreItem } from '@/application/ports';
import { TtlCache } from '@/infrastructure/cache/ttl-cache';

const ME = '76561198000000001';
const SIS = '76561198000000002';
const HIDDEN = '76561198000000003';

const steam: SteamAccountSource = {
  resolveProfiles: async (refs) => refs.map((r) => ({ steamId: r.startsWith('7656') ? r : ME, name: r === SIS ? 'Hermana' : r === HIDDEN ? 'Oculto' : 'Yo' })),
  ownedGames: async (id) => (id === HIDDEN ? null : id === ME
    ? [{ appId: 10, name: 'A', playtimeMinutes: 300, lastPlayed: 1 }, { appId: 20, name: 'B', playtimeMinutes: 0, lastPlayed: 0 }]
    : [{ appId: 20, name: 'B', playtimeMinutes: 50, lastPlayed: 1 }, { appId: 30, name: 'C', playtimeMinutes: 0, lastPlayed: 0 }]),
  achievements: async (_id, appId) => (appId === 10 ? { unlocked: 5, total: 5 } : null),
};
const item = (appId: number): StoreItem => ({
  appId, name: `Game ${appId}`, type: 0, visible: true, percentPositive: 90, reviewCount: 5000, reviewLabel: null,
  tagIds: [], playerCategoryIds: [2], releaseYear: 2020, description: '', developers: [], imageUrl: null,
});
const store: StoreCatalogSource = { items: async (ids) => ids.map(item), tagNames: async () => ({}) };
const deps = { steam, store, catalog: { critic: { 10: { metacritic: 80, genres: ['Rol'] } }, durations: {} } };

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

describe('CachedSteamAccount', () => {
  it('asks Steam for achievements only when the game was played again', async () => {
    const { CachedSteamAccount } = await import('@/infrastructure/steam/cached-steam-account');
    let calls = 0;
    const cached = new CachedSteamAccount({ ...steam, achievements: async () => { calls++; return { unlocked: 1, total: 2 }; } });
    await cached.achievements(ME, 10, 100);
    await cached.achievements(ME, 10, 100);
    expect(calls).toBe(1);
    await cached.achievements(ME, 10, 200); // played since
    expect(calls).toBe(2);
  });
});
