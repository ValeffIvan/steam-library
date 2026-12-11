/**
 * Hardened JSON-over-HTTP client for outbound calls.
 * - Only allowlisted hosts (no SSRF via crafted IDs/URLs).
 * - Timeouts, bounded retries with backoff, per-host minimum spacing (rate limiting).
 * - Responses validated with zod before use.
 * - Secrets (?key=…) are redacted from any error message.
 */
import type { z } from 'zod';

const ALLOWED_HOSTS = new Set(['api.steampowered.com', 'store.steampowered.com', 'api.igdb.com', 'id.twitch.tv']);

export class HttpError extends Error {
  constructor(public readonly status: number, url: string) {
    super(`HTTP ${status} en ${redact(url)}`);
    this.name = 'HttpError';
  }
}

export function redact(url: string): string {
  return url.replace(/([?&](?:key|access_token|client_secret)=)[^&]+/gi, '$1***');
}

export interface RequestOptions {
  timeoutMs?: number;
  retries?: number;
  /** Status codes treated as "no data" (returns null instead of throwing). */
  emptyOn?: number[];
  /** For POST APIs (IGDB). Secrets go in headers or the body, never in the URL. */
  method?: 'GET' | 'POST';
  body?: string;
  headers?: Record<string, string>;
}

const lastCall = new Map<string, number>();
const minSpacingMs = new Map<string, number>([
  ['api.steampowered.com', 25], // starts ≤40 req/s; responses overlap
  ['store.steampowered.com', 1400], // appdetails is limited to ~200 requests / 5 min
  ['api.igdb.com', 260], // 4 requests / second
]);
const hostQueues = new Map<string, Promise<void>>();

/** Serializes calls per host and keeps the minimum spacing between them. */
async function throttle(host: string): Promise<void> {
  const spacing = minSpacingMs.get(host) ?? 0;
  const prev = hostQueues.get(host) ?? Promise.resolve();
  const turn = prev.then(async () => {
    const wait = (lastCall.get(host) ?? 0) + spacing - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall.set(host, Date.now());
  });
  hostQueues.set(host, turn.catch(() => undefined));
  return turn;
}

export async function getJson<S extends z.ZodTypeAny>(
  url: string,
  schema: S,
  opts: RequestOptions = {},
): Promise<z.infer<S> | null> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) {
    throw new Error(`Host no permitido: ${parsed.hostname}`);
  }
  const retries = opts.retries ?? 3;
  for (let attempt = 0; ; attempt++) {
    await throttle(parsed.hostname);
    let res: Response;
    try {
      res = await fetch(parsed, {
        method: opts.method ?? 'GET',
        body: opts.body,
        headers: { 'User-Agent': 'steam-library/1.0', Accept: 'application/json', ...opts.headers },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000),
        redirect: 'error',
        cache: 'no-store',
      });
    } catch (err) {
      if (attempt >= retries) throw new Error(`Fallo de red en ${redact(url)}: ${(err as Error).message}`);
      await sleep(backoff(attempt));
      continue;
    }
    if (res.ok) {
      const body: unknown = await res.json().catch(() => null);
      const result = schema.safeParse(body);
      if (!result.success) throw new Error(`Respuesta inesperada de ${redact(url)}: ${result.error.issues[0]?.message}`);
      return result.data;
    }
    if (opts.emptyOn?.includes(res.status)) return null;
    if (res.status === 401 || res.status === 403) throw new HttpError(res.status, url);
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      await sleep(res.status === 429 ? 30_000 * (attempt + 1) : backoff(attempt));
      continue;
    }
    throw new HttpError(res.status, url);
  }
}

const backoff = (attempt: number) => 1000 * 2 ** attempt + Math.floor(Math.random() * 250);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
