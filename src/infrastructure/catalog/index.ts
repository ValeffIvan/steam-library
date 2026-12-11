/**
 * Public, non-personal catalog shipped with the code: Metacritic + genres
 * (from the store, slow to fetch) and HowLongToBeat durations.
 * Grows with `npm run catalog:enrich`.
 */
import type { Catalog } from '@/application/live-library';
import type { CriticInfo } from '@/application/ports';
import type { Duration } from '@/domain/game';
import criticJson from './critic.json';
import durationsJson from './durations.json';

const critic: Record<string, CriticInfo> = {};
for (const [id, v] of Object.entries(criticJson as Record<string, { m: number | null; g: string[] }>)) {
  critic[id] = { metacritic: v.m, genres: v.g };
}

export const catalog: Catalog = {
  critic,
  durations: durationsJson as Record<string, Duration>,
};
