import { Redis } from '@upstash/redis';
import type { KeyValueStore } from '@/application/ports';

const CHUNK = 300; // keeps each request well under Upstash's size limit

/**
 * Upstash Redis (REST). Storage is an optimization, never a dependency:
 * if Redis fails, reads behave as misses and writes are skipped.
 */
export class UpstashKV implements KeyValueStore {
  private readonly redis: Redis;

  constructor(url: string, token: string, private readonly prefix = 'sl:') {
    this.redis = new Redis({ url, token, automaticDeserialization: true });
  }

  private k(key: string) { return this.prefix + key; }

  private async safe<T>(op: () => Promise<T>, fallback: T): Promise<T> {
    try { return await op(); } catch (err) {
      console.error('kv error', (err as Error).name);
      return fallback;
    }
  }

  get<T>(key: string): Promise<T | null> {
    return this.safe(() => this.redis.get<T>(this.k(key)), null);
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    await this.safe(() => this.redis.set(this.k(key), value, { ex: ttlSeconds }), null);
  }

  async hgetMany<T>(key: string, fields: readonly string[]): Promise<Array<T | null>> {
    if (!fields.length) return [];
    const out: Array<T | null> = [];
    for (let i = 0; i < fields.length; i += CHUNK) {
      const part = fields.slice(i, i + CHUNK);
      const r = await this.safe(() => this.redis.hmget<Record<string, T>>(this.k(key), ...part), null);
      for (const f of part) out.push(r?.[f] ?? null);
    }
    return out;
  }

  async hgetAll<T>(key: string): Promise<Record<string, T>> {
    return (await this.safe(() => this.redis.hgetall<Record<string, T>>(this.k(key)), null)) ?? {};
  }

  async hsetMany(key: string, entries: Record<string, unknown>, ttlSeconds: number): Promise<void> {
    const list = Object.entries(entries);
    if (!list.length) return;
    await this.safe(async () => {
      const p = this.redis.pipeline();
      for (let i = 0; i < list.length; i += CHUNK) p.hset(this.k(key), Object.fromEntries(list.slice(i, i + CHUNK)));
      p.expire(this.k(key), ttlSeconds);
      await p.exec();
    }, null);
  }
}
