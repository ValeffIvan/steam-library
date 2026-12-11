import type { AppDetails, AppDetailsSource, AppInfo, Defer, KeyValueStore, PlayerCountSource } from '@/application/ports';
import { TtlCache } from '../cache/ttl-cache';

const DAY_S = 24 * 60 * 60;
/** Metacritic and genres barely change: an app is looked up again after a month. */
const STALE_MS = 30 * DAY_S * 1000;
/** Background lookups per visit (Steam allows ~1 every 1.5 s, so ~45 s of work). */
export const WARM_PER_VISIT = 30;

type Entry = { at: number; v: AppDetails | null };
const HASH = 'app';

/**
 * Per-app details, shared by every visitor and saved forever-ish, so each app
 * costs one slow Steam request in total, not one per visitor.
 */
export class CachedAppInfo implements AppInfo {
  private readonly mem = new TtlCache<number, Entry>(60_000, 60 * 60 * 1000);
  private readonly players = new TtlCache<number, number | null>(5_000, 10 * 60 * 1000);
  private warming = false;
  version = 0;
  private pausedUntil = 0;

  constructor(
    private readonly source: AppDetailsSource,
    private readonly playerCount: PlayerCountSource,
    private readonly kv: KeyValueStore,
    private readonly defer: Defer,
  ) {}

  private async entries(appIds: readonly number[]): Promise<Map<number, Entry>> {
    const out = new Map<number, Entry>();
    const notInMem = appIds.filter((id) => {
      const e = this.mem.get(id);
      if (e) out.set(id, e);
      return !e;
    });
    if (notInMem.length) {
      const saved = await this.kv.hgetMany<Entry>(HASH, notInMem.map(String));
      notInMem.forEach((id, i) => {
        const e = saved[i];
        if (e) { out.set(id, e); this.mem.set(id, e); }
      });
    }
    return out;
  }

  async known(appIds: readonly number[]): Promise<Record<string, AppDetails>> {
    const found = await this.entries(appIds);
    const out: Record<string, AppDetails> = {};
    for (const [id, e] of found) if (e.v) out[String(id)] = e.v;
    return out;
  }

  warm(appIds: readonly number[]): void {
    if (this.warming || Date.now() < this.pausedUntil || !appIds.length) return;
    this.warming = true;
    this.defer(async () => {
      try {
        const have = await this.entries(appIds);
        const todo = appIds.filter((id) => { const e = have.get(id); return !e || Date.now() - e.at > STALE_MS; })
          .slice(0, WARM_PER_VISIT);
        // One at a time: an open game panel only waits for the current lookup, not the whole batch.
        for (const id of todo) if (!(await this.lookup(id))) break;
      } finally {
        this.warming = false;
      }
    });
  }

  /** Fetches and saves one app. false when Steam is rate limiting (stop for now). */
  private async lookup(appId: number): Promise<Entry | null> {
    let v: AppDetails | null;
    try {
      v = await this.source.details(appId);
    } catch {
      this.pausedUntil = Date.now() + 2 * 60 * 1000;
      return null;
    }
    const e: Entry = { at: Date.now(), v };
    this.mem.set(appId, e);
    this.version++;
    await this.kv.hsetMany(HASH, { [appId]: e }, 365 * DAY_S);
    return e;
  }

  /** For the game panel: saved data, or a live lookup. `null` details = Steam busy or no store page. */
  async game(appId: number): Promise<{ details: AppDetails | null; players: number | null; busy: boolean }> {
    const [saved, players] = await Promise.all([
      this.entries([appId]).then((m) => m.get(appId)),
      this.players.getOrLoad(appId, () => this.playerCount.currentPlayers(appId).catch(() => null)),
    ]);
    if (saved && Date.now() - saved.at < STALE_MS) return { details: saved.v, players, busy: false };
    const fresh = Date.now() < this.pausedUntil ? null : await this.lookup(appId);
    if (fresh) return { details: fresh.v, players, busy: false };
    return { details: saved?.v ?? null, players, busy: !saved };
  }
}
