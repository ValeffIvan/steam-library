/**
 * Grows the public catalog (src/infrastructure/catalog/critic.json) with
 * Metacritic scores and genres for games it doesn't know yet.
 *
 *   npm run catalog:enrich -- <perfil> [<perfil> ...]
 *
 * Takes the games of the given public profiles. appdetails is rate-limited
 * (~200 requests / 5 min), so this is a CLI, not something the website does.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { loadSteamKey } from '../src/infrastructure/config';
import { SteamAppDetailsCritic, SteamStoreCatalog } from '../src/infrastructure/steam/store-catalog';
import { SteamWebApi } from '../src/infrastructure/steam/steam-web-api';

const FILE = path.join(process.cwd(), 'src/infrastructure/catalog/critic.json');

async function main() {
  const refs = process.argv.slice(2);
  if (!refs.length) throw new Error('Uso: npm run catalog:enrich -- <perfil> [<perfil> ...]');
  const key = loadSteamKey();
  if (!key) throw new Error('Falta STEAM_API_KEY en .env.local');
  const steam = new SteamWebApi(key);
  const store = new SteamStoreCatalog();
  const critic = new SteamAppDetailsCritic();

  const catalog: Record<string, { m: number | null; g: string[] }> = JSON.parse(await fs.readFile(FILE, 'utf8'));
  const profiles = await steam.resolveProfiles(refs);
  const ids = new Set<number>();
  for (const p of profiles) for (const g of (await steam.ownedGames(p.steamId)) ?? []) ids.add(g.appId);
  const items = await store.items([...ids].filter((id) => !catalog[id]));
  const missing = items.filter((s) => s.type === 0 && s.visible && s.reviewCount > 0);
  console.log(`${missing.length} juegos nuevos para el catálogo`);

  const save = async () => {
    const sorted = Object.fromEntries(Object.entries(catalog).sort((a, b) => Number(a[0]) - Number(b[0])));
    await fs.writeFile(FILE, JSON.stringify(sorted));
  };
  for (const [i, s] of missing.entries()) {
    const info = await critic.info(s.appId);
    catalog[s.appId] = { m: info?.metacritic ?? null, g: info?.genres ?? [] };
    if ((i + 1) % 25 === 0) { await save(); console.log(`${i + 1}/${missing.length}`); }
  }
  await save();
  console.log('Listo. Hacé commit de critic.json para que llegue a la web.');
}

main().catch((err: unknown) => {
  console.error(`Error: ${(err as Error).message}`);
  process.exit(1);
});
