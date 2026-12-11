'use server';
import { redirect } from 'next/navigation';
import { PrivateLibraryError, ProfileNotFoundError, TooManyProfilesError } from '@/application/errors';
import { library } from '@/server/container';

export interface LookupState { error?: string; input?: string }

/** Resolves pasted profiles (URLs, SteamIDs or custom names) and opens their library. */
export async function lookupProfiles(_prev: LookupState, form: FormData): Promise<LookupState> {
  const raw = form.get('profiles');
  const input = typeof raw === 'string' ? raw.slice(0, 1500) : '';
  let ids: string[];
  try {
    ids = await library.resolve(input);
  } catch (err) {
    if (err instanceof ProfileNotFoundError || err instanceof TooManyProfilesError || err instanceof PrivateLibraryError) {
      return { error: err.message, input };
    }
    console.error('lookupProfiles', (err as Error).name);
    return { error: 'Steam no respondió. Probá de nuevo en un rato.', input };
  }
  if (!ids.length) return { error: 'Pegá el link de tu perfil de Steam.', input };
  redirect(`/p/${ids.join('-')}`);
}
