import type { Defer, DurationSource, KeyValueStore } from '@/application/ports';
import type { Duration } from '@/domain/game';
import { TtlCache } from '../cache/ttl-cache';

const DAY = 24 * 60 * 60 * 1000;
/** Known durations barely move; unknown ones may appear later as people submit times. */
const STALE_KNOWN = 60 * DAY;
const STALE_UNKNOWN = 7 * DAY;
const HASH = 'dur';

type Entry = { at: number; v: Duration | null };

/** Durations are the same for everyone: saved per app and shared, refreshed in the background. */
export class CachedDurations implements DurationSource {
  private readonly mem = new TtlCache<number, Entry>(60_000, 60 * 60 * 1000);

  constructor(private readonly inner: DurationSource, private readonly kv: KeyValueStore, private readonly defer: Defer) {}

  async durations(appIds: readonly number[]): Promise<Record<string, Duration>> {
    const found = new Map<number, Entry>();
    const notInMem = appIds.filter((id) => { const e = this.mem.get(id); if (e) found.set(id, e); return !e; });
    const saved = notInMem.length ? await this.kv.hgetMany<Entry>(HASH, notInMem.map(String)) : [];
    const missing: number[] = [];
    const stale: number[] = [];
    notInMem.forEach((id, i) => {
      const e = saved[i];
      if (!e) { missing.push(id); return; }
      found.set(id, e);
      this.mem.set(id, e);
      if (Date.now() - e.at > (e.v ? STALE_KNOWN : STALE_UNKNOWN)) stale.push(id);
    });

    if (missing.length) for (const [id, e] of await this.fetch(missing)) found.set(id, e);
    if (stale.length) this.defer(() => this.fetch(stale));

    const out: Record<string, Duration> = {};
    for (const [id, e] of found) if (e.v) out[String(id)] = e.v;
    return out;
  }

  private async fetch(ids: number[]): Promise<Map<number, Entry>> {
    const got = await this.inner.durations(ids);
    const at = Date.now();
    const out = new Map<number, Entry>();
    const entries: Record<string, Entry> = {};
    for (const id of ids) {
      const e: Entry = { at, v: got[String(id)] ?? null };
      out.set(id, e);
      entries[String(id)] = e;
      this.mem.set(id, e);
    }
    await this.kv.hsetMany(HASH, entries, 365 * 24 * 60 * 60);
    return out;
  }
}

/** When IGDB is not configured: no durations, no requests. */
export const noDurations: DurationSource = { durations: async () => ({}) };
