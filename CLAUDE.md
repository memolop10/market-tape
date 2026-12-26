# Market Tape

Pantalla de precios de mercado en vivo. Miles de instrumentos actualizándose
solos sin que la interfaz se trabe, con datos públicos de Binance y sin backend.

Quinto proyecto del portafolio de Guillermo López Vargas
(`C:\Users\maste\Documents\my-profile`), donde **sustituye al Pokédex**.
El plan completo —decisiones, fases y pendientes— está en [PLAN.md](./PLAN.md);
léelo antes de proponer nada.

Estado actual: **solo andamiaje**. No hay código del proyecto todavía;
`src/App.tsx` es un marcador de posición.

## Órdenes

```bash
npm run dev         # servidor de desarrollo
npm run build       # tipos + build de producción
npm run lint        # eslint
npm run typecheck   # tsc -b
npm test            # vitest, una pasada
npm run test:watch
```

Node 22. El alias `@/` apunta a `src/`.

`npm test` falla mientras no exista ningún archivo `*.test.ts(x)` en `src/`:
es el comportamiento correcto de Vitest, no un fallo de configuración.

## La idea entera, en un párrafo

Entran del orden de mil precios por segundo. La versión que escribe casi todo el
mundo los mete en el estado de React y llama a `setState` por mensaje, con lo
que cada precio provoca un render que recorre las diez mil filas para descubrir
que cambió una celda. Aquí los precios **no entran en React**: se acumulan en un
buffer que se vacía una vez por cuadro contra un almacén externo, y cada celda se
suscribe a su propia clave con `useSyncExternalStore`. Cuando llega el precio de
BTCUSDT se entera la celda de BTCUSDT y nadie más; si esa fila no está en
pantalla, no se entera nadie.

Hay dos estados y no se mezclan:

| | El caudal | La interfaz |
| --- | --- | --- |
| Qué es | Precios: último, 24 h, volumen, rango | Filtro, orden, fila abierta, estado de la conexión |
| Cada cuánto cambia | ~1.000 por segundo | Unas veces por minuto, cuando una persona actúa |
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
- **`!ticker@arr` llega una vez por segundo con mil símbolos dentro**, no mil
  veces por segundo: Binance lo limita a 1000 ms. React 19 agrupa los `setState`
  del mismo tick, así que ese stream en solitario no basta para demostrar el
  problema. El caudal honesto suma varias suscripciones `@trade`, que no están
  limitadas.
- En la terminal, el `!` de `!ticker@arr` tiene significado en bash: la URL va
  entre comillas simples.
- Los endpoints y los nombres de campo de Binance del PLAN están **citados de
  memoria**. Confírmalos en la documentación antes de escribir el almacén.
- Binance está bloqueado en algunos países, EE. UU. entre ellos. Como el sitio es
  front puro, la conexión sale del navegador de quien lo abre: hace falta el
  respaldo de Kraken y un estado de «sin conexión» que no parezca roto.
