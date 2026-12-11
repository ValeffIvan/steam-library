export default function Loading() {
  return (
    <div className="skeleton-page" aria-busy="true" aria-label="Cargando biblioteca">
      <div className="sk sk--title" />
      <div className="sk sk--tabs" />
      <div className="grid">
        {Array.from({ length: 8 }, (_, i) => <div key={i} className="sk sk--card" />)}
      </div>
    </div>
  );
}
