import { ProfileForm } from '@/presentation/components/ProfileForm';

export default function Home() {
  return (
    <main id="main" className="landing">
      <p className="eyebrow"><span aria-hidden="true" className="dot" />Steam · Familia</p>
      <h1 className="landing__title">¿Qué juego <span>jugamos hoy?</span></h1>
      <p className="lead">
        Pegá tu perfil de Steam y mirá toda tu biblioteca, o la de tu familia combinada, ordenada por lo que vale la pena:
        reseñas de Steam, Metacritic, duración de la historia y tus logros.
      </p>
      <ProfileForm />
      <ul className="landing__points">
        <li><b>Sin cuenta ni login.</b> Usamos la API pública de Steam.</li>
        <li><b>No guardamos nada.</b> Tu biblioteca se consulta en el momento.</li>
        <li><b>Compartible.</b> Cada biblioteca tiene su propio link, con filtros incluidos.</li>
      </ul>
    </main>
  );
}
