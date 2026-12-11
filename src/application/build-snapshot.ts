/**
 * Turns the raw, per-source data into the denormalized snapshot the UI reads.
 * Pure: everything it needs is passed in.
 */
import {
  type Achievements, type Duration, type Game, GENRES, type Genre, type LibrarySnapshot, type PlayMode,
  derivePlayStatus,
} from '@/domain/game';
import { adjustedSteamScore, combinedScore } from '@/domain/scoring';
import type { CriticInfo, OwnedGame, Profile, StoreItem } from './ports';

export interface RawLibraries {
  me: string; // steamId
  profiles: Profile[];
  owned: Record<string, OwnedGame[]>; // steamId → games
}

export interface RawData {
  libraries: RawLibraries;
  achievements: Record<string, Achievements>;
  store: Record<string, StoreItem>;
  tagNames: Record<string, string>;
  critic: Record<string, CriticInfo>;
  durations: Record<string, Duration>;
  /** Hours on family-shared games are not in the API; kept from earlier syncs. */
  familyPlaytime: Record<string, { playtimeMinutes: number; lastPlayed: number }>;
}

const NON_GAME = /test server|playtest|public test|\bbeta\b|\bdemo\b|alpha test|staging|prologue|closed beta|soundtrack/i;

const MODE_CATEGORIES: ReadonlyArray<[PlayMode, readonly number[]]> = [
  ['Un jugador', [2]],
  ['Cooperativo', [9, 38, 39, 48]],
  ['Co-op online', [38]],
  ['Pantalla compartida', [24, 37, 39]],
  ['Multijugador', [1, 49, 36, 47]],
  ['MMO', [20]],
];

const isGenre = (x: string): x is Genre => (GENRES as readonly string[]).includes(x);

export function buildSnapshot(raw: RawData, now: Date = new Date()): LibrarySnapshot {
  const nameOf = new Map(raw.libraries.profiles.map((p) => [p.steamId, p.name]));
  const me = nameOf.get(raw.libraries.me) ?? 'Yo';

  // Merge every profile's library into one entry per app.
  const merged = new Map<number, { name: string; owners: string[]; mine?: OwnedGame }>();
  for (const [steamId, games] of Object.entries(raw.libraries.owned)) {
    const owner = nameOf.get(steamId) ?? steamId;
    for (const g of games) {
      const e = merged.get(g.appId) ?? { name: g.name, owners: [] };
      if (!e.owners.includes(owner)) e.owners.push(owner);
      if (steamId === raw.libraries.me) e.mine = g;
      merged.set(g.appId, e);
    }
  }
  // Family games you played but no longer show up anywhere else still count.
  for (const appId of Object.keys(raw.familyPlaytime)) {
    const id = Number(appId);
    if (!merged.has(id) && raw.store[appId]) merged.set(id, { name: raw.store[appId].name ?? appId, owners: [] });
  }

  const games: Game[] = [];
  for (const [appId, e] of merged) {
    const key = String(appId);
    const s = raw.store[key];
    const critic = raw.critic[key];
    const fam = raw.familyPlaytime[key];
    const playtimeMinutes = e.mine?.playtimeMinutes || fam?.playtimeMinutes || 0;
    const lastPlayed = e.mine?.lastPlayed || fam?.lastPlayed || 0;
    const achievements = raw.achievements[key] ?? null;
    const tags = (s?.tagIds ?? []).map((t) => raw.tagNames[String(t)]).filter((t): t is string => !!t).slice(0, 6);
    const metacritic = critic?.metacritic ?? null;
    const steamAdj = adjustedSteamScore(s?.percentPositive ?? null, s?.reviewCount ?? 0);
    const cats = new Set(s?.playerCategoryIds ?? []);
    const genreSource = critic?.genres?.length ? critic.genres : tags;
    const d = raw.durations[key];
    const name = s?.name || e.name;

    games.push({
      appId,
      name,
      owners: e.owners,
      playtimeMinutes,
      lastPlayed,
      steamPercent: s?.percentPositive ?? null,
      reviewCount: s?.reviewCount ?? 0,
      reviewLabel: s?.reviewLabel ?? null,
      metacritic,
      score: combinedScore(steamAdj, metacritic),
      tags,
      genres: [...new Set(genreSource.filter(isGenre))],
      modes: MODE_CATEGORIES.filter(([, ids]) => ids.some((i) => cats.has(i))).map(([m]) => m),
      year: s?.releaseYear ?? null,
      description: (s?.description ?? '').slice(0, 280),
      developers: (s?.developers ?? []).slice(0, 2).join(', '),
      isNonGame: !s || s.type !== 0 || NON_GAME.test(name),
      imageUrl: s?.imageUrl ?? null,
      achievements,
      duration: d && (d.main != null || d.completionist != null) ? d : null,
      status: derivePlayStatus(playtimeMinutes, achievements),
    });
  }

  return {
    generatedAt: now.toISOString(),
    me,
    owners: [me, ...raw.libraries.profiles.map((p) => p.name).filter((n) => n !== me)],
    games,
  };
}
