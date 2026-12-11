# ¿Qué jugamos hoy? · Biblioteca de Steam

Pegás tu perfil de Steam, o el de toda tu familia, y ves la biblioteca combinada, ordenada por lo que vale la pena jugar. Cada juego muestra:
- reseñas de Steam;
- Metacritic (se busca en vivo y queda guardado para todos);
- cuánto dura cada juego (IGDB, opcional: hace falta una app gratis de Twitch, ver abajo);
- ficha de cada juego con jugadores en este momento, precio y links (Steam, Metacritic, HowLongToBeat);
- tu tiempo jugado y tus logros;
- de quién es.

Tiene filtros por tipo, modo (cooperativo, pantalla compartida…), etiquetas, duración y puntaje, y vistas listas: *Qué jugar*, *Cortos y buenos*, *Con amigos*, *Cerca del platino*.

No hay login. Los datos salen de la API de Steam y se guardan en Redis: la segunda visita es instantánea y a Steam solo se le pide lo que cambió.

## Desarrollo

```bash
npm install
npm run setup     # pide tu clave de la Steam Web API y la guarda en .env.local (git-ignored)
npm run dev       # http://127.0.0.1:3000
```

| Script | Qué hace |
|---|---|
| `npm test` / `npm run typecheck` / `npm run lint` | Calidad. |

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
- **Almacenamiento.** No hay datos fijos en el código: todo sale de Steam. Metacritic y los géneros se piden de a un juego (Steam limita esa consulta a ~1 cada 1,5 s): se buscan al abrir la ficha y, de a 25 por visita, en segundo plano, y quedan guardados para todos los visitantes. Lo que se trae de Steam (tienda, juegos de cada perfil, logros) se guarda en Upstash Redis, o en memoria si no está configurado. Al volver, la página carga al instante y refresca en segundo plano solo lo que cambió.
- **Consultas mínimas.** Los logros se vuelven a pedir solo si jugaste ese juego desde la última vez. La tienda se refresca cada 3 días y se comparte entre todos los visitantes. La lista de juegos se muestra guardada y se actualiza en segundo plano cada 15 min.
- **Filtros.** Viven en la URL: los links se pueden compartir y el servidor filtra y pagina.

## Seguridad

- **Clave de Steam.** Solo existe en el servidor (`server-only`) y nunca llega al navegador. Se redacta en los mensajes de error.
- **CSP.** Nonce por request (`src/proxy.ts`) con `strict-dynamic`. Además: `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` y `noindex`.
- **Rate limit por IP.** Búsquedas y cargas de biblioteca tienen límite; si se supera devuelve 429.
- **Entrada.** Toda la entrada se valida: SteamIDs con regex, como mucho 6 perfiles, y query params con allowlists y topes. Una URL mal formada nunca rompe la página.
- **HTTP saliente.** Solo HTTPS a hosts de Steam permitidos, sin redirects, con timeout, reintentos y throttle.
- **Imágenes.** Pasan por `/_next/image`, que solo acepta rutas de apps de los CDN de Steam.

## Duraciones (opcional)

Las horas para terminar cada juego salen de [IGDB](https://api-docs.igdb.com/), la base de juegos de Twitch (API oficial y gratis).
1. Entrá a https://dev.twitch.tv/console con tu cuenta de Twitch (hace falta tener activada la verificación en dos pasos).
2. *Register Your Application*: cualquier nombre, OAuth Redirect URL `http://localhost`, categoría *Application Integration*, tipo *Confidential*.
3. Copiá el *Client ID*, generá un *Client Secret* y cargalos en Vercel como `IGDB_CLIENT_ID` e `IGDB_CLIENT_SECRET`.

Sin esas variables el sitio funciona igual, solo que sin duraciones.
