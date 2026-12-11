# ¿Qué jugamos hoy? · Biblioteca de Steam

Pegás tu perfil de Steam, o el de toda tu familia, y ves la biblioteca combinada, ordenada por lo que vale la pena jugar. Cada juego muestra:
- reseñas de Steam;
- Metacritic;
- duración (HowLongToBeat);
- tu tiempo jugado y tus logros;
- de quién es.

Tiene filtros por tipo, modo (cooperativo, pantalla compartida…), etiquetas, duración y puntaje, y vistas listas: *Qué jugar*, *Cortos y buenos*, *Con amigos*, *Cerca del platino*.

No hay login ni base de datos: cada biblioteca se consulta en el momento a la API de Steam y se cachea unos minutos en memoria.

## Desarrollo

```bash
npm install
npm run setup     # pide tu clave de la Steam Web API y la guarda en .env.local (git-ignored)
npm run dev       # http://127.0.0.1:3000
```

| Script | Qué hace |
|---|---|
| `npm test` / `npm run typecheck` / `npm run lint` | Calidad. |
| `npm run catalog:enrich -- <perfil>` | Suma al catálogo público las notas de Metacritic y los géneros de los juegos de ese perfil. Hay que hacer commit del resultado. |

Los perfiles tienen que tener los **detalles de juego públicos**. Si no, Steam no devuelve sus juegos.

## Deploy

El sitio está en Vercel y se despliega solo con cada push a `main`. La única configuración es la variable de entorno `STEAM_API_KEY`, que se carga en Vercel como secreto.

## Arquitectura (Clean Architecture)

```
src/
  domain/          reglas puras: Game, estados, puntaje, filtros/orden/facetas (queryLibrary)
  application/     casos de uso (resolveProfileInput, loadLiveSnapshot, browseLibrary), puertos y errores
  infrastructure/  adaptadores: Steam Web API, tienda, HTTP seguro, caché TTL, catálogo público
  presentation/    componentes React, URL ⇄ consulta
  server/          raíz de composición (server-only)
  app/             rutas: / (buscar perfil), /p/<steamids> (biblioteca), server action
```

- **Dependencias.** Van hacia adentro: `domain` no conoce Next ni Steam.
- **Datos públicos y personales.** Los datos que son iguales para todos (Metacritic, géneros, duraciones) viven en `src/infrastructure/catalog/*.json`. Los datos personales no se guardan nunca.
- **Caché.** La tienda se cachea por juego (24 h) y se comparte entre visitantes. Cada biblioteca se cachea 20 min. Para escalar a varias instancias, se cambia `TtlCache` por Redis/KV con la misma interfaz.
- **Filtros.** Viven en la URL: los links se pueden compartir y el servidor filtra y pagina.

## Seguridad

- **Clave de Steam.** Solo existe en el servidor (`server-only`) y nunca llega al navegador. Se redacta en los mensajes de error.
- **CSP.** Nonce por request (`src/proxy.ts`) con `strict-dynamic`. Además: `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` y `noindex`.
- **Rate limit por IP.** Búsquedas y cargas de biblioteca tienen límite; si se supera devuelve 429.
- **Entrada.** Toda la entrada se valida: SteamIDs con regex, como mucho 6 perfiles, y query params con allowlists y topes. Una URL mal formada nunca rompe la página.
- **HTTP saliente.** Solo HTTPS a hosts de Steam permitidos, sin redirects, con timeout, reintentos y throttle.
- **Imágenes.** Pasan por `/_next/image`, que solo acepta rutas de apps de los CDN de Steam.
