import { NextResponse } from 'next/server';
import { games } from '@/server/container';

/** Data for the game panel. Public, the same for everyone: cached by the CDN for a while. */
export async function GET(_req: Request, { params }: { params: Promise<{ appId: string }> }) {
  const raw = (await params).appId;
  if (!/^[1-9]\d{0,8}$/.test(raw)) return NextResponse.json({ error: 'appId inválido' }, { status: 400 });
  try {
    const info = await games.info(Number(raw));
    return NextResponse.json(info, {
      headers: { 'Cache-Control': info.busy ? 'no-store' : 'public, s-maxage=600, stale-while-revalidate=3600' },
    });
  } catch {
    return NextResponse.json({ error: 'Steam no respondió' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
