import Link from 'next/link';

export default function NotFound() {
  return (
    <main id="main" className="empty empty--page">
      <span aria-hidden="true">🔎</span>
      <h1>No encontramos ese perfil</h1>
      <p className="muted">Revisá el link o probá con tu SteamID.</p>
      <Link className="btn btn--primary" href="/">Volver</Link>
    </main>
  );
}
