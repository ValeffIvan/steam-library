/**
 * Configuration. The Steam key is read only on the server (composition root and
 * CLIs) from STEAM_API_KEY: .env.local in development, a secret env var in Vercel.
 */
import { z } from 'zod';

const KeySchema = z.string().regex(/^[0-9A-Fa-f]{32}$/);

export function loadSteamKey(): string | undefined {
  const raw = process.env.STEAM_API_KEY;
  if (!raw) return undefined;
  const r = KeySchema.safeParse(raw.trim());
  if (!r.success) throw new Error('STEAM_API_KEY inválida: debe tener 32 caracteres hexadecimales.');
  return r.data;
}
