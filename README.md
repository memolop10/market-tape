# Market Tape

Pantalla de precios de mercado en vivo: cientos de instrumentos actualizándose
solos, con datos públicos de Binance, sin backend y sin que la interfaz se
trabe.

El reto no es lo que se ve. Es la cantidad de datos que entra por detrás.

> **Estado: fases 0 a 3 cerradas, la 4 casi.** El tablero está publicado y en
> vivo: 741 pares contra USDT con scroll fluido, filtro y orden, respaldo de
> Kraken, reconexión con resync y botón de pausa. El antes y después contra
> `?render=full` ya está medido y está más abajo; lo que falta de la fase 4 es
> llevar el caudal a mil mensajes por segundo con `@depth@100ms`, que arrastra
> parte de la fase 5. El plan completo está en [PLAN.md](./PLAN.md).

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
| Foto inicial y resync | `GET api.binance.com/api/v3/ticker/24hr` | 3.779 símbolos y 1,9 MB; 3.167 con precio de verdad, 741 de ellos en USDT |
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

Binance está bloqueado en algunos países, EE. UU. entre ellos, y la conexión
sale del navegador de quien abre el enlace. Por eso hay **dos fuentes**: el feed
las prueba en orden y se queda con la que responda.

| | Binance | Kraken |
| --- | --- | --- |
| Papel | Principal | Respaldo |
| Pares | 741 contra USDT | 622 contra USD |
| Caudal medido | ~265 msg/s | ~12 msg/s |
| La foto | Por REST, 1,9 MB | Por el propio socket |
| Los campos | Texto, hay que convertir | Números, y la variación ya hecha |

Kraken no sustituye a Binance —mueve veinte veces menos— pero convierte «esto se
ve roto desde tu país» en «esto funciona». Probado en el navegador con Binance
apuntando a un host muerto: la tabla aparece con los 622 pares contra USD, el
selector de moneda cambia solo y el subtítulo dice de dónde salen los precios.

Y si la conexión se corta a mitad, el socket reintenta con espera creciente —1,
2, 4, 8, 16, 30 segundos, con un cuarto de azar para que mil navegadores no
reintenten en el mismo milisegundo y se estrellen contra el tope de conexiones
por IP—. Al volver se pide la foto otra vez, que es la mitad que casi nadie
hace: reconectar es fácil, asumir que **el mercado siguió moviéndose mientras no
mirabas** es lo que deja la tabla al día en vez de con los precios de antes de la
caída. Agotados los ocho intentos, se salta a la otra fuente; si tampoco
responde, la pantalla lo dice y ofrece reintentar a mano.

## Rendimiento

### Lo medido hasta ahora

El buffer, con caudal sintético y generador sembrado —mismo número en cualquier
máquina—. Mide la tubería y no el pintado, porque corre en Node y no hay nada
en pantalla:

| 1.000 msg/s durante 10 s, 200 pares | Sin buffer | Con buffer |
| --- | --- | --- |
| Veces que el consumidor se despierta | 10.000 | **625** |
| Actualizaciones de celda entregadas | 10.000 | 7.893 |

El factor que importa es el primero: **16 veces menos despertares**. El segundo
es el matiz honesto, y conviene decirlo antes de que lo pregunten: fundir dos
precios del mismo par ahorra poco cuando el caudal está repartido, porque dos
mensajes del mismo símbolo rara vez caen en el mismo cuadro de 16 ms. Medido:
**0 % fundido con 2.000 pares y 30 % con 20**. Lo que el buffer ahorra siempre no
es el número de actualizaciones, es el número de veces que hay que reaccionar.

Y el almacén, esta vez contra la foto entera y el caudal de verdad —3.162
símbolos vivos, `!miniTicker@arr` más cinco streams `@trade`—, reordenando por
volumen en cada vaciado:

| | |
| --- | --- |
| Sembrar los 3.162 símbolos | 4,6 ms, una vez |
| Vaciado, mediana | **2,36 ms** |
| Vaciado, peor cuadro | 2,55 ms |
| Vaciados fuera del presupuesto de 16 ms | **0** |

Dos avisos sobre esa cifra, porque un número sin su letra pequeña es publicidad.
Está medida en Node, sin pintar nada: los 13,6 ms que sobran son los que tendrá
que pagar la tabla. Y se tomó con el mercado tranquilo —38 mensajes por
segundo—, así que el reordenado corrió dos veces por segundo y no sesenta; a
pleno caudal serían 2,36 ms × 60, o sea un 14 % del procesador solo en ordenar.
Ahí es donde la fase 2 tendrá que afinar: reordenar solo cuando un símbolo que
cambió pueda de verdad cambiar de sitio.

Y la tabla larga, ya en el navegador con los 741 pares contra USDT:

| | |
| --- | --- |
| Filas que dice tener | 741 |
| Filas en el DOM | **28** |
| Alto del espaciador | 20.748 px, exactamente 741 × 28 |
| Vaciado con la tabla ordenada por variación de 24 h | 0,60 ms de mediana a 233 msg/s |

Ordenar por variación es el caso peor a propósito: con esa columna el orden de
las 741 filas puede cambiar en cada paquete, que es por donde la tormenta de
renders volvería si el índice no viviera en el almacén. Las dos afinaciones que
bajaron los 2,36 ms a 0,60 están en `buildIndex`: el valor por el que se ordena
se calcula una vez por símbolo en vez de dentro del comparador, y la función
**devuelve la misma referencia cuando el orden resultante no cambió**, así que un
precio que no mueve a nadie de sitio no despierta a la tabla.

### El antes y el después, en el navegador

Lo de arriba mide la tubería. Esto mide la pantalla: build de producción
(`npm run preview`), los 741 pares contra USDT y el mismo guion en los dos
modos —pulsar una fila, ochenta flechas abajo, veinte tramos de scroll y otras
ochenta flechas—.

`?render=full` apaga las dos decisiones del proyecto **a la vez**, y esa fue la
corrección que hizo falta para que la comparación significara algo: por separado
se tapan entre sí. Sin suscripción por clave —un render del árbol por mensaje— y
sin virtualización —las 741 filas en el DOM en vez de las 29 que caben—.

| Con el caudal entrando y la tabla en scroll | Market Tape | `?render=full` |
| --- | --- | --- |
| Filas en el DOM | **29** | 741 |
| Vaciados por segundo | 21 | 67, uno por mensaje |
| Peor cuadro del vaciado, mediana por segundo | **0,70 ms** | 3,70 ms |
| Peor cuadro del vaciado, pico | **1,0 ms** | 5,4 ms |
| Peor interacción medida (Event Timing) | **24 ms** | 104 ms |
| Peor tecla | **24 ms** | 64 ms |
| CLS mientras se usa | 0,0002 | 0 |
| Tareas de más de 50 ms | 0 | 0 |

Chrome sobre Windows 11, las dos series seguidas para que el mercado no fuera
otro: 139 mensajes por segundo de mediana en el modo normal y 67 en el de fuerza
bruta. Al modo lento le tocó **menos** caudal, así que el margen va en su contra
y no a su favor.

Y dos cosas que la tabla no dice, porque un número sin su letra pequeña es
publicidad:

- **Ninguno de los dos modos produjo una sola tarea larga.** A 140 mensajes por
  segundo, una máquina de hoy aguanta también la versión ingenua: lo que se
  degrada es la respuesta a la tecla —de 24 a 104 ms, cuatro veces—, no la
  fluidez. El caudal que de verdad la rompe es el de `@depth@100ms`, unas mil
  actualizaciones por segundo, y para eso el parseo tiene que dejar de tirar los
  mensajes de profundidad: medir con mensajes que el proyecto descarta sería un
  truco, no una demostración. Es lo que falta para cerrar esta medición.
- **El CLS no es cero, es 0,011**, y el proyecto venía diciendo que sí. No pasa
  con la tabla en marcha —ahí son 0,0002— sino en el arranque, cuando el aviso
  de «cargando» deja sitio a la tabla. Es un salto real y queda contado.

### Lo que el proyecto se compromete a cumplir

- Tiempo por cuadro bajo 16 ms con el stream a pleno caudal y la tabla en
  scroll.
- Ningún render del árbol de React provocado por la llegada de un precio.
- La interfaz nunca miente sobre la frescura del dato: si el stream está caído,
  lo dice.
- Navegable con teclado, con la tabla recorrible y el foco visible.
- `prefers-reduced-motion` apaga el parpadeo de las celdas; el color se queda.
- Sin datos inventados en producción: si no hay conexión, se ve el estado real.

El modo de fuerza bruta se conserva tras el flag `?render=full` para poder
enseñar la diferencia en vivo: un render del árbol por mensaje y la tabla entera
en el DOM. No es código muerto ni un tablero aparte —es este mismo con las dos
decisiones apagadas—, y es la mitad de la demostración, porque una mejora sin su
antes solo se puede contar.

El botón de **pausa** es lo que permite enseñarlo sin recargar: congela la cinta
—deja de vaciar el buffer, no de pintar—, y al reanudar entra de una vez todo lo
que se movió, porque el buffer ya lo fundió por símbolo. En pausa la insignia lo
dice: un tablero congelado con el punto verde sería justo la mentira que el
proyecto promete no contar.

La medición vive en `src/metrics/`: `frameMeter.ts` cronometra cada vaciado con
una ventana de un segundo —el peor cuadro además de la mediana, porque la media
de la sesión esconde justo los tirones— y `vitals.ts` saca INP, CLS y LCP del
navegador, que es la vara que no podemos maquillar nosotros.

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

Node 22. El alias `@/` apunta a `src/`. Las pruebas viven junto a lo que
prueban.

## Stack

React 19 · TypeScript · Vite 8 · Tailwind v4 · Vitest + Testing Library ·
Netlify.

---

Quinto proyecto del portafolio de Guillermo López Vargas.
