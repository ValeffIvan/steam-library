import { type NextRequest, NextResponse } from 'next/server';

/**
 * Per-request CSP nonce + security headers.
 * - Scripts: only Next's own, tagged with the nonce ('strict-dynamic').
 * - Images: same-origin only; Steam covers go through /_next/image (allowlisted in next.config).
 * - Styles: 'unsafe-inline' is needed because next/image and next/font set inline styles;
 *   scripts (the real XSS vector) stay strict.
 */
// Best-effort rate limit per IP and server instance. Each new profile costs a few
// hundred Steam API calls, so lookups and library loads are capped. Cached views
// are cheap, but they still count: the limit is generous for a human.
const WINDOW_MS = 60_000;
const LIMITS = { lookup: 12, library: 60, game: 90 } as const;
const hits = new Map<string, { n: number; reset: number }>();

function limited(key: string, max: number): boolean {
  const now = Date.now();
  if (hits.size > 10_000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  const e = hits.get(key);
  if (!e || e.reset < now) { hits.set(key, { n: 1, reset: now + WINDOW_MS }); return false; }
  return ++e.n > max;
}

export function proxy(request: NextRequest) {
  const ip = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  const path = request.nextUrl.pathname;
  const kind = request.method === 'POST' ? 'lookup' : path.startsWith('/p/') ? 'library' : path.startsWith('/api/game/') ? 'game' : null;
  if (kind && limited(`${kind}:${ip}`, LIMITS[kind])) {
    return new NextResponse('Demasiadas consultas. Esperá un minuto y probá de nuevo.', {
      status: 429, headers: { 'Retry-After': '60', 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const isDev = process.env.NODE_ENV === 'development';
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self'${isDev ? ' ws:' : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set('Content-Security-Policy', csp);
  return res;
}

export const config = {
  matcher: [
    {
      source: '/((?!_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
