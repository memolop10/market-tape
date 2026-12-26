# Plan de Market Tape

Pantalla de precios de mercado en vivo: miles de instrumentos actualizándose
solos sin que la interfaz se trabe. Quinto proyecto del portafolio de Guillermo
López Vargas, **sustituye al Pokédex**.

El reto no es lo que se ve. Es la cantidad de datos que entra por detrás.

## Qué hueco cubre

| Hueco del portafolio | Cómo lo cubre |
| --- | --- |
| Rendimiento | Sería el único proyecto cuyo reto central es ese. Hoy el sitio lo afirma en el stack, en el README y en los criterios de calidad, sin un proyecto detrás |
| Dominio | Siete años en banca y seguros y ningún proyecto en finanzas. Este lo pone, sin tocar nada bajo NDA |
| Estado | Cubre lo que dejaba el Pokédex, pero con una decisión argumentada —almacén externo porque React no aguanta el caudal— en vez de la heredada del tutorial |
| API | Rompe el patrón de las dos APIs de juguete. Datos de mercado reales, públicos y gratuitos |

Y se demuestra solo: quien abra el enlace entiende en tres segundos que eso no
es una lista paginada.

## Decisiones tomadas

| Decisión | Elegido | Por qué |
| --- | --- | --- |
| Nombre | `market-tape` / *Market Tape* | *Tape* es el término del gremio (la *ticker tape*): un reclutador de fintech lo reconoce, y funciona igual dentro y fuera de México |
| Fuente de datos | Binance, streams públicos | Sin clave, sin cuota y cotiza 24/7: el enlace funciona un domingo a medianoche |
| Respaldo | Kraken (`wss://ws.kraken.com`) | Binance está bloqueado en EE. UU. y la conexión sale del navegador del visitante |
| Estado del caudal | Almacén propio + `useSyncExternalStore` | React no aguanta mil actualizaciones por segundo; el caudal no debe pasar por el árbol |
| Estado de interfaz | `useState` normal | Filtro, orden y fila abierta cambian cuando una persona hace algo. Para eso React sirve de sobra |
| Virtualización | Propia, no librería | Alto de fila fijo: son treinta líneas y se explica en una entrevista sin abrir documentación ajena |
| Validación | Zod solo en la foto REST | Validar cada mensaje a mil por segundo se come el presupuesto del cuadro. El stream se parsea a mano |
| React Compiler | No | Si el compilador memoiza por su cuenta, la mejora deja de ser una decisión demostrable y no se puede enseñar el antes |
| Backend | Ninguno | Los streams son públicos. CineIA ya cubre el fullstack |
| Stack | React 19 · TS · Vite 8 · Tailwind v4 | El mismo del portafolio y del CV. El proyecto no es la excusa para estrenar herramienta |
| Pruebas | Vitest + Testing Library | Lo que ya se usa. El almacén y el buffer se prueban sin montar nada |
| Deploy | Netlify | Donde ya están los otros cuatro |

Lo que deliberadamente **no** se usa, y el README tiene que decirlo: Redux,
Zustand, TanStack Virtual, TanStack Query ni monorepo. Zustand es un almacén
externo con `useSyncExternalStore` debajo; escribirlo a mano es justo la parte
demostrable, y son unas cuarenta líneas.

## Los cuatro problemas de verdad

Cada uno da una línea de `highlights` en la tarjeta del portafolio. Son
decisiones, no características.

**01 · La tormenta de renders.** React está pensado para que el estado cambie
cuando una persona hace algo, no mil veces por segundo porque el mercado se
mueve. *Lo fácil:* `useState` con el array de precios. *Lo nuestro:* almacén
fuera de React, suscripción por clave con `useSyncExternalStore` y los precios
acumulados en un buffer que se vacía una vez por cuadro. Sesenta
actualizaciones por segundo como techo, lleguen los precios que lleguen.

**02 · La tabla larga.** Diez mil filas son cincuenta mil nodos, para enseñar
catorce. *Lo fácil:* instalar una librería de tabla virtualizada y aceptar su
API. *Lo nuestro:* virtualización propia; el alto de fila es fijo, así que la
ventana visible es una división y un `translateY`.

**03 · La conexión se cae.** Reconectar es la parte obvia; la que casi nadie
resuelve es que durante la caída el mercado siguió moviéndose. *Lo nuestro:*
reconexión con espera creciente —uno, dos, cuatro, ocho segundos, con algo de
azar para no sincronizar a todos los clientes— y al volver, una petición REST
que rellena el hueco antes de reanudar el stream. La interfaz dice en todo
momento si lo que ves está vivo o es la última foto buena.

**04 · Demostrarlo.** «Optimización de rendimiento» sin un número es una
palabra. *Lo nuestro:* INP, CLS y tiempo por cuadro medidos con `web-vitals`,
con el antes y el después de cada decisión en una tabla del README. Y el modo de
fuerza bruta conservado tras un flag (`?render=full`) para enseñar la
diferencia en vivo.

## De dónde salen los datos

| Para qué | Endpoint | Qué entrega |
| --- | --- | --- |
| La tabla entera | `wss://stream.binance.com:9443/ws/!ticker@arr` | Un paquete **por segundo** con todos los pares que se movieron —entre 800 y 1.300—, cada uno con último precio, variación de 24 h, volumen y rango |
| La fila abierta | `wss://stream.binance.com:9443/ws/btcusdt@trade` | Cada operación individual del par seleccionado, decenas de veces por segundo. **Sin límite de frecuencia** |
| Foto inicial y resync | `GET api.binance.com/api/v3/ticker/24hr` | El estado completo por REST: al cargar, para no arrancar con la tabla vacía, y al reconectar, para tapar el hueco |

Los campos llegan con claves de una letra y **todos como texto**: `s` símbolo,
`c` último precio, `P` variación de 24 h en %, `h`/`l` máximo y mínimo, `v`
volumen. La conversión a número ocurre en el camino caliente.

En la terminal, el `!` de `!ticker@arr` tiene significado en bash: la URL va
entre comillas simples.

### El matiz que cambia el diseño

`!ticker@arr` **no llega mil veces por segundo: llega una vez por segundo con
mil símbolos dentro.** Binance lo limita a 1000 ms. Como React 19 agrupa los
`setState` del mismo tick, la versión ingenua sobreviviría razonablemente bien a
ese stream en solitario, y alguien técnico lo notará.

Por eso el caudal honesto es **`!ticker@arr` para la tabla más varias
suscripciones `@trade` abiertas a la vez**, que no están limitadas. La fase 1
tiene que abrir las dos cosas, no solo la primera.

### Por qué cripto y no acciones

La cripto cotiza las 24 horas, todos los días. La bolsa cierra a las tres de la
tarde, los fines de semana y los feriados. Si un reclutador abre el enlace un
domingo por la noche —que es cuando la gente revisa portafolios— un tablero de
acciones está congelado, todo en cero, y parece roto. Finnhub o Alpaca darían
acciones gratis; por eso no sirven aquí.

## Fases

El orden importa: cada fase deja algo que ya se puede enseñar, así el proyecto
es publicable aunque se pare a la mitad.

- [ ] **Fase 0 — Andamiaje.** Hecho: Vite + React 19 + TS, Tailwind v4, ESLint,
      Vitest con jsdom, alias `@/`, scripts. Queda: repo en GitHub, sitio en
      Netlify y CI en GitHub Actions.
- [ ] **Fase 1 — La tubería.** Conexión a `!ticker@arr` *y* a un par de streams
      `@trade`, foto inicial por REST, buffer vaciado por
      `requestAnimationFrame`, almacén externo y una tabla corta de treinta
      filas. Sin virtualizar todavía.
      *Queda enseñable: precios reales moviéndose en pantalla.*
- [ ] **Fase 2 — La tabla larga.** Virtualización propia sobre alto de fila
      fijo, suscripción por clave en cada celda, filtro instantáneo y orden por
      columna.
      *Queda enseñable: mil quinientos pares con scroll fluido. Aquí deja de ser
      un demo.*
- [ ] **Fase 3 — La realidad.** Reconexión con espera creciente, resync por REST
      al volver, respaldo de Kraken y el estado de la conexión visible.
      *Queda enseñable: apagas el wifi y el tablero se comporta.*
- [ ] **Fase 4 — La prueba.** Medición con `web-vitals`, el modo de fuerza bruta
      tras `?render=full` y la tabla de antes y después en el README. Pruebas
      del almacén, del buffer y del cálculo de la ventana visible.
      *Queda enseñable: los números que respaldan la palabra «rendimiento».*
- [ ] **Fase 5 — El detalle.** Ficha del instrumento con el stream `@trade`,
      sparkline y profundidad de mercado.
      *Es lo primero que se recorta si el tiempo aprieta.*
- [ ] **Fase 6 — El portafolio.** Quitar el Pokédex de
      `src/data/projects.ts`, añadir la tarjeta nueva con los cuatro
      `highlights` y `eyebrow: 'Tiempo real · Rendimiento'`, y actualizar
      `PLAN.md` y `README.md` del portafolio.
      *Cierra el trabajo: el sitio deja de cargar un ejercicio de curso.*

## Criterios de calidad

El proyecto afirma rendimiento. Tiene que cumplirlo, igual que el portafolio
cumple lo suyo:

- El tiempo por cuadro se mantiene bajo 16 ms con el stream a pleno caudal y la
  tabla en scroll.
- Ningún render del árbol de React provocado por la llegada de un precio.
- La interfaz nunca miente sobre la frescura del dato: si el stream está caído,
  lo dice.
- Navegable con teclado, con la tabla recorrible y el foco visible.
- `prefers-reduced-motion` apaga el parpadeo de las celdas; el color se queda.
- Sin datos inventados en producción: si no hay conexión, se ve el estado real,
  no un maniquí.

## Antes de escribir código

- [ ] Confirmar los tres endpoints y los nombres de campo en la documentación de
      Binance: están citados de memoria y cambian.
- [ ] Abrir el stream en la consola del navegador y mirar un mensaje real de
      `!ticker@arr` antes de diseñar el almacén.
- [ ] Comprobar desde qué países responde Binance, para saber si el respaldo de
      Kraken es la fase 3 o la fase 1.
- [ ] Medir el intervalo real de `@trade` en un par líquido, para dimensionar el
      buffer con un número y no con una suposición.

## Decisiones abiertas

- **Ordenar por precio.** El filtro y el orden producen una lista derivada que
  depende de los precios; si se ordena por volumen o por variación de 24 h, el
  orden de las 2.500 filas cambia con cada paquete y la tormenta vuelve por la
  puerta de atrás. Propuesta: el índice ordenado se recalcula **dentro del mismo
  `flush`**, una vez por cuadro, y vive en el almacén junto a los precios, no en
  React. La tabla se suscribe a «el orden cambió» como una clave más.
- **Idioma de la interfaz.** `index.html` está en `lang="es"`, como el
  portafolio. El portafolio tiene pendiente su versión en inglés; cuando llegue,
  esto se decide de una vez para los dos.
