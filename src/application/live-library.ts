/**
 * Use cases for the public site: anyone pastes one or more Steam profiles and
 * sees their combined library, fetched live from Steam. Nothing personal is
 * stored per profile; shared, non-personal data (Metacritic, genres) is looked up
 * once per game for everyone, slowly, in the background.
 */
import type { Achievements, LibrarySnapshot } from '@/domain/game';
import { type RawData, buildSnapshot, missingDetails } from './build-snapshot';
import { PrivateLibraryError, TooManyProfilesError } from './errors';
import type { AppInfo, DurationSource, Profile, SteamAccountSource, StoreCatalogSource } from './ports';

export const MAX_PROFILES = 6;
/** Achievements cost one request per game: only the most-played ones are fetched. */
export const MAX_ACHIEVEMENT_GAMES = 250;
/** Barely-opened games almost never have achievements worth showing. */
const MIN_MINUTES_FOR_ACHIEVEMENTS = 15;

export interface LiveDeps {
  steam: SteamAccountSource;
  store: StoreCatalogSource;
  appInfo: AppInfo;
  durations: DurationSource;
}

const STEAM_ID = /^7656119\d{10}$/;
export const isSteamId = (s: string) => STEAM_ID.test(s);

/** Free text ("url, url\nvanity") → resolved profiles (first one is "you"). */
export async function resolveProfileInput(steam: SteamAccountSource, input: string): Promise<Profile[]> {
  const refs = [...new Set(input.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean))];
  if (!refs.length) return [];
  if (refs.length > MAX_PROFILES) throw new TooManyProfilesError(MAX_PROFILES);
  return steam.resolveProfiles(refs);
}

export async function loadLiveSnapshot(deps: LiveDeps, steamIds: readonly string[]): Promise<LibrarySnapshot> {
  const ids = [...new Set(steamIds)].filter(isSteamId);
  if (!ids.length) throw new Error('Sin perfiles');
  if (ids.length > MAX_PROFILES) throw new TooManyProfilesError(MAX_PROFILES);
  const { steam, store, appInfo, durations } = deps;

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

  const [items, tagNames, achievements, details, times] = await Promise.all([
    store.items(allIds),
    store.tagNames(),
    steam.achievements(me.steamId, mostPlayed),
    appInfo.known(allIds),
    // Optional extra: a failure here must never break the library.
    durations.durations(allIds).catch(() => ({})),
  ]);

  const snap = buildSnapshot({
    libraries,
    achievements: Object.fromEntries(Object.entries(achievements).filter((e): e is [string, Achievements] => e[1] != null)),
    store: Object.fromEntries(items.map((it) => [String(it.appId), it])),
    tagNames: Object.fromEntries(Object.entries(tagNames).map(([k, v]) => [String(k), v])),
    details,
    durations: times,
    familyPlaytime: {},
  });
  appInfo.warm(missingDetails(snap, details));
  return { ...snap, hiddenProfiles: profiles.filter((_, i) => !owned[i]).map((p) => p.name) };
}
