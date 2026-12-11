/**
 * Use cases for the public site: anyone pastes one or more Steam profiles and
 * sees their combined library, fetched live from Steam. Nothing personal is
 * stored; shared, non-personal data (Metacritic, durations) comes from the catalog.
 */
import type { Achievements, Duration, LibrarySnapshot } from '@/domain/game';
import { type RawData, buildSnapshot } from './build-snapshot';
import { PrivateLibraryError, TooManyProfilesError } from './errors';
import type { CriticInfo, OwnedGame, Profile, SteamAccountSource, StoreCatalogSource } from './ports';

export const MAX_PROFILES = 6;
/** Achievements cost one request per game: only the most-played ones are fetched. */
export const MAX_ACHIEVEMENT_GAMES = 250;
/** Barely-opened games almost never have achievements worth showing. */
const MIN_MINUTES_FOR_ACHIEVEMENTS = 15;

export interface Catalog {
  critic: Readonly<Record<string, CriticInfo>>;
  durations: Readonly<Record<string, Duration>>;
}

export interface LiveDeps {
  steam: SteamAccountSource;
  store: StoreCatalogSource;
  catalog: Catalog;
  concurrency?: number;
}

const STEAM_ID = /^7656119\d{10}$/;
export const isSteamId = (s: string) => STEAM_ID.test(s);

/** Free text ("url, url\nvanity") → resolved SteamIDs (first one is "you"). */
export async function resolveProfileInput(steam: SteamAccountSource, input: string): Promise<string[]> {
  const refs = [...new Set(input.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean))];
  if (!refs.length) return [];
  if (refs.length > MAX_PROFILES) throw new TooManyProfilesError(MAX_PROFILES);
  return (await steam.resolveProfiles(refs)).map((p) => p.steamId);
}

export async function loadLiveSnapshot(deps: LiveDeps, steamIds: readonly string[]): Promise<LibrarySnapshot> {
  const ids = [...new Set(steamIds)].filter(isSteamId);
  if (!ids.length) throw new Error('Sin perfiles');
  if (ids.length > MAX_PROFILES) throw new TooManyProfilesError(MAX_PROFILES);
  const { steam, store, catalog } = deps;

  const profiles: Profile[] = await steam.resolveProfiles(ids);
  const me = profiles[0];
  const owned = await Promise.all(profiles.map((p) => steam.ownedGames(p.steamId)));
  if (!owned[0]) throw new PrivateLibraryError(me.name);

  const libraries: RawData['libraries'] = { me: me.steamId, profiles: [], owned: {} };
  profiles.forEach((p, i) => {
    const games = owned[i];
    if (!games) return; // private family member: skipped, the page says so
    libraries.profiles.push(p);
    libraries.owned[p.steamId] = games;
  });

  const allIds = [...new Set(Object.values(libraries.owned).flat().map((g) => g.appId))];
  const mostPlayed = owned[0].filter((g) => g.playtimeMinutes >= MIN_MINUTES_FOR_ACHIEVEMENTS)
    .sort((a, b) => b.playtimeMinutes - a.playtimeMinutes).slice(0, MAX_ACHIEVEMENT_GAMES);

  const [items, tagNames, achievements] = await Promise.all([
    store.items(allIds),
    store.tagNames(),
    fetchAchievements(steam, me.steamId, mostPlayed, deps.concurrency ?? 10),
  ]);

  const snap = buildSnapshot({
    libraries,
    achievements,
    store: Object.fromEntries(items.map((it) => [String(it.appId), it])),
    tagNames: Object.fromEntries(Object.entries(tagNames).map(([k, v]) => [String(k), v])),
    critic: catalog.critic as Record<string, CriticInfo>,
    durations: catalog.durations as Record<string, Duration>,
    familyPlaytime: {},
  });
  return { ...snap, hiddenProfiles: profiles.filter((_, i) => !owned[i]).map((p) => p.name) };
}

async function fetchAchievements(steam: SteamAccountSource, steamId: string, games: OwnedGame[], concurrency: number) {
  const out: Record<string, Achievements> = {};
  let next = 0;
  const worker = async () => {
    while (next < games.length) {
      const g = games[next++];
      const a = await steam.achievements(steamId, g.appId, g.lastPlayed).catch(() => null);
      if (a) out[String(g.appId)] = a;
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, games.length) }, worker));
  return out;
}
