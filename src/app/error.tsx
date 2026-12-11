'use client';

// Never shows error details to the user: they can contain paths or internals.
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="empty empty--page" role="alert">
      <span aria-hidden="true">⚠️</span>
      <h1>Algo salió mal</h1>
      <p className="muted">No se pudo cargar la biblioteca. Si acabás de sincronizar, probá de nuevo.</p>
      <button type="button" className="btn btn--primary" onClick={reset}>Reintentar</button>
    </main>
  );
}
