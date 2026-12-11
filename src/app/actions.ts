'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { PrivateLibraryError, ProfileNotFoundError, TooManyProfilesError } from '@/application/errors';
import { library } from '@/server/container';

const LAST_LIBRARY_COOKIE = 'last-library';

export interface LookupState { error?: string; input?: string }

/** Resolves pasted profiles (URLs, SteamIDs or custom names) and opens their library. */
export async function lookupProfiles(_prev: LookupState, form: FormData): Promise<LookupState> {
  const raw = form.get('profiles');
  const input = typeof raw === 'string' ? raw.slice(0, 1500) : '';
  let profiles: Awaited<ReturnType<typeof library.resolve>>;
  try {
    profiles = await library.resolve(input);
  } catch (err) {
    if (err instanceof ProfileNotFoundError || err instanceof TooManyProfilesError || err instanceof PrivateLibraryError) {
      return { error: err.message, input };
    }
    console.error('lookupProfiles', (err as Error).name);
    return { error: 'Steam no respondió. Probá de nuevo en un rato.', input };
  }
  if (!profiles.length) return { error: 'Pegá el link de tu perfil de Steam.', input };
  const path = `/p/${profiles.map((p) => p.steamId).join('-')}`;
  // Remembered only in this browser, so the home page can offer "back to your library".
  (await cookies()).set(LAST_LIBRARY_COOKIE, JSON.stringify({ path, name: profiles[0].name.slice(0, 64) }), {
    path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', httpOnly: true, secure: process.env.NODE_ENV === 'production',
  });
  redirect(path);
}
