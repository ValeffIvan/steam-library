import type { StoreCatalogSource, StoreItem } from '@/application/ports';
import { TtlCache } from '../cache/ttl-cache';

const DAY = 24 * 60 * 60 * 1000;

/** Store data is the same for everyone: cache it per app and share it across visitors. */
export class CachedStoreCatalog implements StoreCatalogSource {
  private readonly items_ = new TtlCache<number, StoreItem | null>(60_000, DAY);
  private readonly tags = new TtlCache<'all', Record<number, string>>(1, DAY);

  constructor(private readonly inner: StoreCatalogSource) {}

  async items(appIds: readonly number[]): Promise<StoreItem[]> {
    const missing = appIds.filter((id) => this.items_.get(id) === undefined);
    if (missing.length) {
      const fetched = await this.inner.items(missing);
      const byId = new Map(fetched.map((it) => [it.appId, it]));
      for (const id of missing) this.items_.set(id, byId.get(id) ?? null);
    }
    return appIds.map((id) => this.items_.get(id)).filter((x): x is StoreItem => !!x);
  }

  tagNames(): Promise<Record<number, string>> {
    return this.tags.getOrLoad('all', () => this.inner.tagNames());
  }
}
