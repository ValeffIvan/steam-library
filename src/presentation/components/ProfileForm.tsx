'use client';
import { useActionState } from 'react';
import { type LookupState, lookupProfiles } from '@/app/actions';

export function ProfileForm() {
  const [state, action, pending] = useActionState<LookupState, FormData>(lookupProfiles, {});
  return (
    <form action={action} className="lookup" aria-describedby="lookup-help">
      <label htmlFor="profiles" className="lookup__label">Tu perfil de Steam</label>
      <textarea id="profiles" name="profiles" rows={3} required maxLength={1500} defaultValue={state.input}
        placeholder={'https://steamcommunity.com/id/tu-nombre\n(opcional) más perfiles de tu familia, uno por línea'}
        aria-invalid={!!state.error} aria-errormessage={state.error ? 'lookup-error' : undefined} />
      <p id="lookup-help" className="lookup__help">
        Link del perfil, SteamID o nombre personalizado. Sumá hasta 5 perfiles más para combinar la biblioteca de tu familia;
        el primero sos vos. Los perfiles tienen que tener los <strong>detalles de juego públicos</strong>.
      </p>
      {state.error && <p id="lookup-error" className="lookup__error" role="alert">{state.error}</p>}
      <button type="submit" className="btn btn--primary lookup__go" disabled={pending}>
        {pending ? 'Buscando…' : 'Ver mi biblioteca'}
      </button>
    </form>
  );
}
