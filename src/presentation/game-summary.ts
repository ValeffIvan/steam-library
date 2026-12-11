/** What the game panel needs from a list row: small and serializable (crosses to the client). */
import type { Game } from '@/domain/game';

export type GameSummary = Pick<Game,
  'appId' | 'name' | 'imageUrl' | 'description' | 'year' | 'developers' | 'steamPercent' | 'reviewCount' | 'reviewLabel'
  | 'metacritic' | 'score' | 'playtimeMinutes' | 'duration' | 'achievements' | 'owners' | 'status' | 'tags'>;

export function toSummary(g: Game): GameSummary {
  const { appId, name, imageUrl, description, year, developers, steamPercent, reviewCount, reviewLabel, metacritic, score,
    playtimeMinutes, duration, achievements, owners, status, tags } = g;
  return { appId, name, imageUrl, description, year, developers, steamPercent, reviewCount, reviewLabel, metacritic, score,
    playtimeMinutes, duration, achievements, owners, status, tags };
}
