/**
 * Use case: read the library with a query (what the page shows).
 */
import { type LibraryPage, type LibraryQuery, queryLibrary } from '@/domain/library-query';
import type { LibrarySnapshot } from '@/domain/game';

export interface BrowseResult extends LibraryPage {
  me: string;
  owners: readonly string[];
  generatedAt: string;
  /** All tags in the library with how many games carry them (for the "all tags" list). */
  tagUniverse: Array<[string, number]>;
  hiddenProfiles: readonly string[];
}

// Computed once per snapshot instance, not per request.
const tagUniverseCache = new WeakMap<LibrarySnapshot, Array<[string, number]>>();

function tagUniverse(snap: LibrarySnapshot): Array<[string, number]> {
  let tags = tagUniverseCache.get(snap);
  if (!tags) {
    const count = new Map<string, number>();
    for (const g of snap.games) if (!g.isNonGame) for (const t of g.tags) count.set(t, (count.get(t) ?? 0) + 1);
    tags = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
    tagUniverseCache.set(snap, tags);
  }
  return tags;
}

export function browseLibrary(snap: LibrarySnapshot, query: LibraryQuery): BrowseResult {
  return {
    ...queryLibrary(snap.games, snap.me, query),
    me: snap.me,
    owners: snap.owners,
    generatedAt: snap.generatedAt,
    tagUniverse: tagUniverse(snap),
    hiddenProfiles: snap.hiddenProfiles ?? [],
  };
}
