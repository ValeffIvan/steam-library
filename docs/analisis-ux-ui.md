# Análisis UX/UI y accesibilidad

Revisión hecha con el agente `ux-reviewer` (`.claude/agents/ux-reviewer.md`), según las heurísticas de Nielsen y WCAG 2.2 AA. Los contrastes se calcularon con la fórmula de WCAG.

## Tarea principal: "¿qué juego juego hoy?"
- **Fortalezas.** Las vistas ya armadas ("Qué jugar", "Cortos y buenos", "Con amigos", "Cerca del platino") llevan a la decisión en 1 clic. Los filtros facetados muestran cuántos resultados daría cada opción, y los chips que darían 0 se deshabilitan. Como el estado vive en la URL, las búsquedas se pueden guardar y compartir.
- **Problema que había (arreglado).** La popularidad mínima (≥ 2.000 reseñas) filtraba en silencio: la pestaña "Todos" decía 1.273, pero se veían 997 juegos. Ahora aparece como una pastilla activa que se puede quitar.

## Cambios aplicados
| Prioridad | Problema | Arreglo |
|---|---|---|
| Crítico | El lector de pantalla no anunciaba el puntaje ni el estado de cada tarjeta. La portada era una parada de foco duplicada. | Se agregó un texto oculto con el puntaje y el estado. La portada salió del orden de tabulación. |
| Crítico | El filtro de popularidad era invisible. | Pastilla "≥ 2.000 reseñas", "Limpiar todo" y un botón en el estado vacío. |
| Crítico | El cajón de filtros en el celular no era un diálogo. | `role="dialog"`, `aria-modal`, el foco entra al abrir, queda atrapado adentro y vuelve al cerrar. Cierra con Escape y bloquea el scroll. |
| Alto | `--mut2` daba 3,3–4,0:1. | Ahora es `#8592aa`: ≥ 5,1:1. |
| Alto | El texto blanco sobre el degradado daba 3,6:1. | Degradado `#6d4ef0 → #4d5fd6`: ≥ 5,2:1. |
| Alto | Las pastillas de estado se perdían sobre portadas claras (1,1:1). | Fondo opaco `rgb(10 13 20 / .78)`: ≥ 7:1. |
| Alto | Los bordes de los controles eran invisibles (1,45:1). | Nuevo token `--ctl` (blanco al 32 %): ≈ 3:1. |
| Alto | El buscador anulaba el foco visible. | Contorno de foco con `--acc2`. |
| Medio | Algunos objetivos táctiles medían menos de 24 px ("ver todas", etiquetas). | Más padding, mínimo 24 px. |
| Medio | Los dueños se anunciaban con `aria-label` en un `span`. | Texto `sr-only`. |
| Medio | Faltaba el `h2` de resultados. | `h2.sr-only` "Resultados". |
| Medio | El botón de vista activo apenas se distinguía (1,14:1). | Fondo violeta cuando está activo. |
| Medio | La tabla de 11 columnas en el celular. | En pantallas de 700 px o menos se ocultan portada, horas, logros y dueños. |
| Bajo | Los enlaces a Steam abren otra pestaña sin avisar. | Aviso `sr-only`. |
| Bajo | No se notaba que había más pestañas para scrollear en el celular. | Desvanecido en el borde (`mask-image`). |

## Pendientes recomendados (no aplicados)
1. **Botón "🎲 Sorprendeme".** Elegiría al azar entre los 20 mejores resultados con los filtros actuales. Es el atajo más directo para la tarea principal.
2. **Explicar el puntaje donde se ve.** Un "¿Cómo se calcula?" junto al anillo o al selector de orden. Hoy la fórmula (65 % Steam + 35 % Metacritic) está solo en el pie.
3. **Datos que solo están en `title`.** La descripción, la duración con extras o al 100 % y la etiqueta de reseñas no llegan con teclado ni con el dedo. Habría que mostrarlas en un `<details>` o en una vista de detalle.
4. **Contadores de pestañas.** Ignoran los filtros activos. Se podría mostrar "X de Y".
5. **Microcopy.**
   - "Sin tocar" incluye juegos con menos de 15 minutos, pero la tarjeta dice "Jugaste 5 min". Convendría unificar.
   - En el celular, "Ver resultados" podría decir "Ver 123 juegos".
6. **Vista por defecto.** Quedó "Todos" porque lo pediste así. "Qué jugar" encajaría más con la pregunta del título.
