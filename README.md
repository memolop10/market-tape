# Market Tape

Pantalla de precios de mercado en vivo: cientos de instrumentos actualizándose
solos, con datos públicos de Binance, sin backend y sin que la interfaz se
trabe.

El reto no es lo que se ve. Es la cantidad de datos que entra por detrás.

> **Estado: fase 0 de 6.** Andamiaje, CI y despliegue listos; la tubería de
> datos todavía no está escrita. El plan completo está en [PLAN.md](./PLAN.md).

## El problema, en un párrafo

Entran cientos de actualizaciones de precio por segundo. La versión que escribe
casi todo el mundo las mete en el estado de React y llama a `setState` por
mensaje, con lo que cada precio provoca un render que recorre las miles de filas
para descubrir que cambió una celda. Aquí los precios **no entran en React**: se
acumulan en un buffer que se vacía una vez por cuadro contra un almacén externo,
y cada celda se suscribe a su propia clave con `useSyncExternalStore`. Cuando
llega el precio de BTCUSDT se entera la celda de BTCUSDT y nadie más; si esa
fila no está en pantalla, no se entera nadie.

Hay dos estados y no se mezclan:

|  | El caudal | La interfaz |
| --- | --- | --- |
| Qué es | Precios: último, 24 h, volumen, rango | Filtro, orden, fila abierta, estado de la conexión |
| Cada cuánto cambia | Cientos de veces por segundo | Unas veces por minuto, cuando una persona actúa |
| Dónde vive | Almacén externo, fuera de React | `useState` normal |

## Decisiones

| Decisión | Elegido | Por qué |
| --- | --- | --- |
| Estado del caudal | Almacén propio + `useSyncExternalStore` | React no aguanta cientos de actualizaciones por segundo; el caudal no debe pasar por el árbol |
| Estado de interfaz | `useState` normal | El filtro y el orden cambian cuando una persona hace algo. Para eso React sirve de sobra |
| Virtualización | Propia, no librería | Alto de fila fijo: la ventana visible es una división y un `translateY` |
| Validación | Zod solo en la foto REST | Validar cada mensaje del stream se come el presupuesto del cuadro; ahí se parsea a mano |
| React Compiler | No | Si el compilador memoiza por su cuenta, la mejora deja de ser una decisión demostrable y no se puede enseñar el antes |
| Backend | Ninguno | Los streams de Binance son públicos: la conexión sale del navegador |

Lo que deliberadamente **no** se usa: Redux, Zustand, TanStack Virtual ni
TanStack Query. Zustand es un almacén externo con `useSyncExternalStore`
debajo; escribirlo a mano es justo la parte demostrable, y son unas cuarenta
líneas.

## De dónde salen los datos

Todo verificado contra la API en vivo, no citado de memoria:

| Para qué | Fuente | Qué entrega |
| --- | --- | --- |
| Foto inicial y resync | `GET api.binance.com/api/v3/ticker/24hr` | El universo completo: 3.779 símbolos, 804 en USDT, 1,9 MB |
| Refresco de la tabla | `wss://stream.binance.com:9443/ws/!miniTicker@arr` | Un paquete por segundo con los símbolos que se movieron: ~54 por paquete, ~41 actualizaciones/s |
| El caudal de verdad | `<símbolo>@trade` | Cada operación individual, sin límite de frecuencia. BTCUSDT ~15/s, ETHUSDT ~10/s |
| Profundidad | `<símbolo>@depth@100ms` | ~4,9 mensajes/s por símbolo, sostenidos |

Las claves del stream son de una letra y **todos los valores llegan como
texto**: `s` símbolo, `c` último precio, `o` apertura de 24 h, `h`/`l` máximo y
mínimo, `v` volumen. El REST entrega los mismos datos con nombres largos
(`lastPrice`, `priceChangePercent`), así que son dos formas distintas y cada
fuente tiene su propio normalizador. `miniTicker` **no trae la variación de
24 h**: se calcula `(c - o) / o`.

`!ticker@arr`, el stream agregado que la documentación describe, **acepta la
suscripción y no entrega un solo paquete** —comprobado 30 s en tres hosts—, igual
que `!bookTicker`. Por eso la tabla se alimenta de `!miniTicker@arr`.

Binance está bloqueado en algunos países, EE. UU. entre ellos. Como la conexión
sale del navegador de quien abre el enlace, hace falta el respaldo de Kraken y
un estado de «sin conexión» que no parezca roto.

## Rendimiento

La tabla de antes y después llega en la fase 4, medida con `web-vitals`. El
proyecto se compromete a:

- Tiempo por cuadro bajo 16 ms con el stream a pleno caudal y la tabla en
  scroll.
- Ningún render del árbol de React provocado por la llegada de un precio.
- La interfaz nunca miente sobre la frescura del dato: si el stream está caído,
  lo dice.
- Navegable con teclado, con la tabla recorrible y el foco visible.
- `prefers-reduced-motion` apaga el parpadeo de las celdas; el color se queda.
- Sin datos inventados en producción: si no hay conexión, se ve el estado real.

El modo de fuerza bruta —todo en `useState`, un render por mensaje— se conserva
tras el flag `?render=full` para poder enseñar la diferencia en vivo.

## Órdenes

```bash
npm run dev         # servidor de desarrollo
npm run build       # tipos + build de producción
npm run lint        # eslint
npm run typecheck   # tsc -b
npm test            # vitest, una pasada
npm run test:watch

node scripts/sondeo-binance.mjs 200 trade   # mide el caudal real de los streams
node scripts/sondeo-binance.mjs 200 depth   # el montaje que llega a ~1.000 msg/s
```

Node 22. El alias `@/` apunta a `src/`. `npm test` falla mientras no exista
ningún archivo `*.test.ts(x)` en `src/`: es el comportamiento correcto de
Vitest, no un fallo de configuración.

## Stack

React 19 · TypeScript · Vite 8 · Tailwind v4 · Vitest + Testing Library ·
Netlify.

---

Quinto proyecto del portafolio de Guillermo López Vargas.
