import { describe, expect, it } from 'vitest';
import { derivePlayStatus, type Game } from '@/domain/game';
import { DEFAULT_QUERY, queryLibrary } from '@/domain/library-query';
import { adjustedSteamScore, combinedScore } from '@/domain/scoring';

describe('scoring', () => {
  it('pulls low-sample scores toward 50%', () => {
    const few = adjustedSteamScore(100, 3)!;
    const many = adjustedSteamScore(100, 100_000)!;
    expect(few).toBeLessThan(many);
    expect(many).toBeGreaterThan(95);
    expect(adjustedSteamScore(null, 10)).toBeNull();
  });
  it('mixes Steam and Metacritic, or uses whichever exists', () => {
    expect(combinedScore(90, 80)).toBeCloseTo(86.5, 1);
    expect(combinedScore(90, null)).toBe(90);
    expect(combinedScore(null, 70)).toBe(70);
    expect(combinedScore(null, null)).toBeNull();
  });
});

describe('play status', () => {
  it('derives status from playtime and achievements', () => {
    expect(derivePlayStatus(0, null)).toBe('new');
    expect(derivePlayStatus(30, null)).toBe('tried');
    expect(derivePlayStatus(500, { unlocked: 3, total: 10 })).toBe('played');
    expect(derivePlayStatus(500, { unlocked: 10, total: 10 })).toBe('platinum');
  });
});

const game = (p: Partial<Game>): Game => ({
  appId: 1, name: 'X', owners: ['Yo'], playtimeMinutes: 0, lastPlayed: 0, steamPercent: 90, reviewCount: 50_000,
  reviewLabel: null, metacritic: null, score: 80, tags: [], genres: [], modes: [], year: 2020, description: '',
  developers: '', isNonGame: false, imageUrl: null, achievements: null, duration: null, status: 'new', ...p,
});

describe('queryLibrary', () => {
  const games = [
    game({ appId: 1, name: 'Pokémon', genres: ['Rol'], modes: ['Un jugador', 'Cooperativo'], score: 90 }),
    game({ appId: 2, name: 'Doom', genres: ['Acción'], modes: ['Un jugador'], score: 85, duration: { main: 12, extra: 20, completionist: 30 } }),
    game({ appId: 3, name: 'Tiny', genres: ['Rol'], reviewCount: 10, score: 99 }),
    game({ appId: 4, name: 'Beta', isNonGame: true }),
  ];
  const q = { ...DEFAULT_QUERY };

  it('hides unpopular games and non-games by default, sorted by score', () => {
    const r = queryLibrary(games, 'Yo', q);
    expect(r.items.map((g) => g.appId)).toEqual([1, 2]);
  });
  it('search ignores accents', () => {
    expect(queryLibrary(games, 'Yo', { ...q, q: 'pokemon' }).total).toBe(1);
  });
  it('modes combine with AND, genres with OR', () => {
    expect(queryLibrary(games, 'Yo', { ...q, modes: ['Un jugador', 'Cooperativo'] }).total).toBe(1);
    expect(queryLibrary(games, 'Yo', { ...q, genres: ['Rol', 'Acción'] }).total).toBe(2);
  });
  it('facet counts ignore their own selection', () => {
    const r = queryLibrary(games, 'Yo', { ...q, genres: ['Rol'] });
    expect(r.facets.genres['Acción']).toBe(1);
  });
  it('max hours filter', () => {
    expect(queryLibrary(games, 'Yo', { ...q, maxHours: 15, onlyKnownDuration: true }).items.map((g) => g.appId)).toEqual([2]);
  });
});
