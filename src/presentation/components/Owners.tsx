/** Small avatar stack of who owns a game. Colors come from CSS ([data-c]). */
export function Owners({ names, me, all }: { names: readonly string[]; me: string; all: readonly string[] }) {
  const label = names.length ? names.map((n) => (n === me ? 'Vos' : n)).join(', ') : 'Compartido';
  return (
    <span className="owners" title={`De: ${label}`}>
      <span className="sr-only">De: {label}</span>
      {names.slice(0, 4).map((n) => (
        <span key={n} className="av" data-c={Math.max(0, all.indexOf(n)) % 7} aria-hidden="true">
          {n === me ? 'Yo' : n.charAt(0).toUpperCase()}
        </span>
      ))}
      {names.length > 4 && <span className="av av--more" aria-hidden="true">+{names.length - 4}</span>}
    </span>
  );
}
