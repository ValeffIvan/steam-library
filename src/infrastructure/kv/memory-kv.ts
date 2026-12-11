import type { KeyValueStore } from '@/application/ports';

/** In-process KeyValueStore: development, tests, and fallback when Redis isn't configured. */
export class MemoryKV implements KeyValueStore {
  private readonly data = new Map<string, { value: unknown; expires: number }>();

  private live(key: string) {
    const e = this.data.get(key);
    if (e && e.expires < Date.now()) { this.data.delete(key); return undefined; }
    return e;
  }

  async get<T>(key: string): Promise<T | null> {
    return (this.live(key)?.value as T) ?? null;
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    this.data.set(key, { value: structuredClone(value), expires: Date.now() + ttlSeconds * 1000 });
  }

  async hgetMany<T>(key: string, fields: readonly string[]): Promise<Array<T | null>> {
    const h = (this.live(key)?.value ?? {}) as Record<string, T>;
    return fields.map((f) => h[f] ?? null);
  }

  async hgetAll<T>(key: string): Promise<Record<string, T>> {
    return { ...((this.live(key)?.value ?? {}) as Record<string, T>) };
  }

  async hsetMany(key: string, entries: Record<string, unknown>, ttlSeconds: number): Promise<void> {
    const h = { ...((this.live(key)?.value ?? {}) as Record<string, unknown>), ...structuredClone(entries) };
    this.data.set(key, { value: h, expires: Date.now() + ttlSeconds * 1000 });
  }
}
