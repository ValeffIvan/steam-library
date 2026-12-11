import { cookies } from 'next/headers';
import Link from 'next/link';
import { z } from 'zod';
import { ProfileForm } from '@/presentation/components/ProfileForm';

const LastLibrary = z.object({ path: z.string().regex(/^\/p\/7656119\d{10}(-7656119\d{10}){0,5}$/), name: z.string().max(64) });

async function lastLibrary() {
  const raw = (await cookies()).get('last-library')?.value;
  if (!raw) return null;
  try { return LastLibrary.parse(JSON.parse(raw)); } catch { return null; }
}

export default async function Home() {
  const last = await lastLibrary();
  return (
    <main id="main" className="landing">
      <p className="eyebrow"><span aria-hidden="true" className="dot" />Steam · Familia</p>
      <h1 className="landing__title">¿Qué juego <span>jugamos hoy?</span></h1>
      <p className="lead">
        Pegá tu perfil de Steam y mirá toda tu biblioteca, o la de tu familia combinada, ordenada por lo que vale la pena:
        reseñas de Steam, Metacritic y tus logros. Cada juego tiene su ficha con jugadores, precio y más.
      </p>
      {last && (
        <Link href={last.path} className="resume">
          <span className="resume__label">Seguir donde quedaste</span>
          <span className="resume__name">Biblioteca de {last.name} →</span>
        </Link>
      )}
      <ProfileForm />
      <ul className="landing__points">
        <li><b>Sin cuenta ni login.</b> Usamos la API pública de Steam.</li>
        <li><b>Rápido la próxima vez.</b> Guardamos lo que ya trajimos de Steam y solo pedimos lo que cambió.</li>
        <li><b>Compartible.</b> Cada biblioteca tiene su propio link, con filtros incluidos.</li>
      </ul>
    </main>
  );
}
