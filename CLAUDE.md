# Market Tape

Pantalla de precios de mercado en vivo. Miles de instrumentos actualizándose
solos sin que la interfaz se trabe, con datos públicos de Binance y sin backend.

Quinto proyecto del portafolio de Guillermo López Vargas
(`C:\Users\maste\Documents\my-profile`), donde **sustituye al Pokédex**.
El plan completo —decisiones, fases y pendientes— está en [PLAN.md](./PLAN.md);
léelo antes de proponer nada.

Estado actual: **fase 0 cerrada, sin código de producto**. El andamiaje, la CI,
el `netlify.toml` y la verificación de los endpoints están hechos; `src/App.tsx`
sigue siendo un marcador de posición. Lo siguiente es la fase 1, la tubería.

## Órdenes

```bash
npm run dev         # servidor de desarrollo
npm run build       # tipos + build de producción
npm run lint        # eslint
npm run typecheck   # tsc -b
npm test            # vitest, una pasada
npm run test:watch

node scripts/sondeo-binance.mjs 200 trade   # mide el caudal real de los streams
```

Node 22. El alias `@/` apunta a `src/`. La CI de GitHub Actions corre esas
mismas cuatro comprobaciones en cada push y cada PR contra `main`.

`npm test` falla mientras no exista ningún archivo `*.test.ts(x)` en `src/`: es
el comportamiento correcto de Vitest, no un fallo de configuración. Por eso la
CI pasa `--passWithNoTests`; ese flag se quita en la fase 4, cuando las pruebas
existan y su ausencia sí sea un fallo.

## La idea entera, en un párrafo

Entran cientos de precios por segundo —mil largos cuando se suman las
suscripciones de profundidad—. La versión que escribe casi todo el mundo los
mete en el estado de React y llama a `setState` por mensaje, con lo que cada
precio provoca un render que recorre los casi cuatro mil símbolos para descubrir
que cambió una celda. Aquí los precios **no entran en React**: se acumulan en un
buffer que se vacía una vez por cuadro contra un almacén externo, y cada celda se
suscribe a su propia clave con `useSyncExternalStore`. Cuando llega el precio de
BTCUSDT se entera la celda de BTCUSDT y nadie más; si esa fila no está en
pantalla, no se entera nadie.

Hay dos estados y no se mezclan:

| | El caudal | La interfaz |
| --- | --- | --- |
| Qué es | Precios: último, 24 h, volumen, rango | Filtro, orden, fila abierta, estado de la conexión |
| Cada cuánto cambia | Cientos por segundo | Unas veces por minuto, cuando una persona actúa |
| Dónde vive | Almacén externo, fuera de React | `useState` normal |

## Reglas de este repo

- **Nada de librerías de estado ni de virtualización.** Redux, Zustand, TanStack
  Virtual y TanStack Query están descartados a propósito: el almacén, el buffer
  y el cálculo de la ventana visible son el proyecto. Escribirlos es lo
  demostrable. Si parece que hace falta una, probablemente el diseño se torció.
- **El camino caliente no valida.** Zod solo en la foto REST. El stream se
  parsea a mano, y los campos de Binance llegan como texto, no como número.
- **El React Compiler está fuera a propósito** (ver el comentario en
  `vite.config.ts`): si el compilador memoiza por su cuenta, la mejora deja de
  ser una decisión que se pueda enseñar con un antes y un después.
- **Ningún render del árbol de React provocado por la llegada de un precio.** Es
  el criterio que define si el proyecto cumple lo que afirma.
- Comentarios y contenido en español, como el portafolio. Los comentarios
  explican **por qué**, no qué hace la línea.
- Los criterios de accesibilidad y rendimiento de [PLAN.md](./PLAN.md) no son
  aspiraciones: el proyecto los presume en público y tiene que cumplirlos.

## Trampas conocidas

- **TypeScript está fijado en `~6.0.3` a propósito. No lo subas a 7.** El peer
  de `typescript-eslint` es `>=4.8.4 <6.1.0` y no hay versión que cubra TS 7, ni
  en canary. Por eso el andamiaje de Vite venía con oxlint; se cambió a ESLint
  para tener `exhaustive-deps`, que es la regla donde este proyecto se rompe en
  silencio, y por consistencia con el portafolio.
- **`!ticker@arr` no entrega datos. No lo uses.** Binance acepta la suscripción
  (`{"result":null}`, y el stream sale en `LIST_SUBSCRIPTIONS`) y después no
  manda un solo paquete; comprobado 30 s en tres hosts. `!bookTicker` igual. El
  único agregado vivo es **`!miniTicker@arr`**, un paquete por segundo con unos
  54 símbolos y **sin la variación de 24 h**: no hay `P`, se calcula
  `(c - o) / o`.
- **El REST y el stream no traen la misma forma.** El stream usa claves de una
  letra (`s`, `c`, `o`, `h`, `l`, `v`, `q`) y el REST nombres largos
  (`lastPrice`, `priceChangePercent`, `openPrice`). Cada fuente lleva su propio
  normalizador. En las dos, los valores llegan como texto.
- **Un solo stream no hace caudal.** `!miniTicker@arr` son ~41 actualizaciones
  por segundo y React 19 agrupa los `setState` del mismo tick: la versión
  ingenua lo aguanta. Las cifras medidas de cada montaje están en el PLAN; la
  palanca que llega a mil por segundo es `@depth@100ms`, no `@trade`.
- **Topes de Binance:** 1.024 streams por conexión y 5 mensajes entrantes por
  segundo. Las suscripciones van en pocos lotes grandes, nunca una por símbolo.
- En la terminal, el `!` de `!miniTicker@arr` tiene significado en bash: la URL
  va entre comillas simples.
- Binance está bloqueado en algunos países, EE. UU. entre ellos. Como el sitio es
  front puro, la conexión sale del navegador de quien lo abre: hace falta el
  respaldo de Kraken y un estado de «sin conexión» que no parezca roto.
