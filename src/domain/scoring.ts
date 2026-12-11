/**
 * Review scoring. Pure functions.
 *
 * Steam's raw % is misleading for games with few reviews (100% of 3 reviews).
 * We use the SteamDB-style adjustment, which pulls the score towards 50% the
 * fewer reviews there are, then blend with Metacritic when available.
 */

export const STEAM_WEIGHT = 0.65;
export const CRITIC_WEIGHT = 0.35;

export function adjustedSteamScore(percentPositive: number | null, reviewCount: number): number | null {
  if (percentPositive == null || !Number.isFinite(percentPositive) || reviewCount <= 0) return null;
  const avg = clamp(percentPositive, 0, 100) / 100;
  return (avg - (avg - 0.5) * 2 ** -Math.log10(reviewCount + 1)) * 100;
}

export function combinedScore(steamAdjusted: number | null, metacritic: number | null): number | null {
  const critic = metacritic != null && metacritic > 0 ? clamp(metacritic, 0, 100) : null;
  if (steamAdjusted != null && critic != null) return round1(STEAM_WEIGHT * steamAdjusted + CRITIC_WEIGHT * critic);
  if (steamAdjusted != null) return round1(steamAdjusted);
  return critic;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
