import type { Defer, KeyValueStore, StoreCatalogSource, StoreItem } from '@/application/ports';
import { TtlCache } from '../cache/ttl-cache';

const DAY_S = 24 * 60 * 60;
/** Reviews move slowly: refresh an app's store data in the background after a few days. */
const STALE_MS = 3 * DAY_S * 1000;

type Entry = { at: number; v: StoreItem | null };

/** Store data is the same for everyone: saved per app, shared across all visitors. */
export class CachedStoreCatalog implements StoreCatalogSource {
  private readonly mem = new TtlCache<number, Entry>(60_000, 60 * 60 * 1000);
  private readonly tags = new TtlCache<'all', Record<number, string>>(1, DAY_S * 1000);

  constructor(private readonly inner: StoreCatalogSource, private readonly kv: KeyValueStore, private readonly defer: Defer) {}

  async items(appIds: readonly number[]): Promise<StoreItem[]> {
    const result = new Map<number, Entry>();
    const notInMem = appIds.filter((id) => {
      const e = this.mem.get(id);
      if (e) result.set(id, e);
      return !e;
    });

    const saved = await this.kv.hgetMany<Entry>('store', notInMem.map(String));
    const missing: number[] = [];
    const stale: number[] = [];
    notInMem.forEach((id, i) => {
      const e = saved[i];
      if (!e) { missing.push(id); return; }
      result.set(id, e);
      this.mem.set(id, e);
      if (Date.now() - e.at > STALE_MS) stale.push(id);
    });

    if (missing.length) for (const [id, e] of await this.fetch(missing)) result.set(id, e);
    if (stale.length) this.defer(() => this.fetch(stale));

    return appIds.map((id) => result.get(id)?.v).filter((x): x is StoreItem => !!x);
  }

  private async fetch(ids: number[]): Promise<Map<number, Entry>> {
    const items = await this.inner.items(ids);
    const byId = new Map(items.map((it) => [it.appId, it]));
    const at = Date.now();
    const out = new Map<number, Entry>();
    const entries: Record<string, Entry> = {};
    for (const id of ids) {
      const it = byId.get(id);
      const e: Entry = { at, v: it ? { ...it, description: it.description.slice(0, 280) } : null };
      out.set(id, e);
      entries[String(id)] = e;
      this.mem.set(id, e);
    }
    await this.kv.hsetMany('store', entries, 30 * DAY_S);
    return out;
  }

  tagNames(): Promise<Record<number, string>> {
    return this.tags.getOrLoad('all', async () => {
      const saved = await this.kv.get<Record<number, string>>('tags');
      if (saved && Object.keys(saved).length) return saved;
      const fresh = await this.inner.tagNames();
      await this.kv.set('tags', fresh, DAY_S);
      return fresh;
    });
  }
}
