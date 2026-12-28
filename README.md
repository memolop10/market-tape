# Market Tape

Pantalla de precios de mercado en vivo: los 741 pares de Binance contra USDT
actualizándose solos con unos mil quinientos mensajes por segundo, con datos
públicos, sin backend y sin que la interfaz se trabe.

Quien lo abre puede **filtrar** por nombre, **ordenar** por cualquier columna,
**recorrer** la tabla con el teclado, **pausar** la cinta para leer una fila sin
perseguir el número, y **abrir un par** —con clic o con Entrar— para ver cómo se
movió en la última hora, qué operaciones se están cruzando y cómo está su libro
de órdenes.

El reto no es lo que se ve. Es la cantidad de datos que entra por detrás.

**[Abrir el tablero](https://market-tape-bit.netlify.app/)** ·
[el mismo con el modo de fuerza bruta](https://market-tape-bit.netlify.app/?render=full),
para ver el antes en vivo.

> Si lo abres desde EE. UU. o desde otro país donde Binance está bloqueado,
> verás los pares de Kraken contra USD en vez de los de Binance contra USDT: la
> conexión sale de tu navegador, y eso es exactamente lo que el respaldo existe
> para resolver. La insignia dice en todo momento de dónde salen los precios.

> **Estado: cerradas las fases 0 a 4 y la 6.** El tablero está publicado y en vivo: 741
> pares contra USDT con scroll fluido, filtro y orden, respaldo de Kraken,
> reconexión con resync, botón de pausa y **1.440 mensajes por segundo de
> mediana** entrando mientras el peor cuadro se queda en 1,1 ms. El antes y
> después contra `?render=full` está medido más abajo, y la tarjeta ya ocupa
> el sitio del Pokédex en el portafolio. Queda la ficha del instrumento, que es
> la fase que el plan marca como la primera en recortarse. El plan completo está
> en [PLAN.md](./PLAN.md).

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
| La gráfica de la ficha | `GET api.binance.com/api/v3/klines` | Una hora en velas de un minuto: 60 puntos por petición, pedidos al abrir una fila |
| La foto del libro | `GET api.binance.com/api/v3/depth` | Veinte escalones por lado, con el `lastUpdateId` que permite empalmar el stream diferencial |
| Foto inicial y resync | `GET api.binance.com/api/v3/ticker/24hr` | 3.779 símbolos y 1,9 MB; 3.167 con precio de verdad, 741 de ellos en USDT |
| Refresco de la tabla | `wss://stream.binance.com:9443/ws/!miniTicker@arr` | Un paquete por segundo con los símbolos que se movieron: ~54 por paquete, ~41 actualizaciones/s |
| El caudal de verdad | `<símbolo>@bookTicker` | Mejor compra y mejor venta cada vez que cambian: **200 pares dan 944 mensajes/s** |
| Las operaciones | `<símbolo>@trade` | Cada cruce individual, sin límite de frecuencia. BTCUSDT ~15/s, ETHUSDT ~10/s |
| Profundidad | `<símbolo>@depth@100ms` | 200 pares dan 379 mensajes/s. Es de la escalera de la fase 5, no del caudal |

Las claves del stream son de una letra y **todos los valores llegan como
texto**: `s` símbolo, `c` último precio, `o` apertura de 24 h, `h`/`l` máximo y
mínimo, `v` volumen. El REST entrega los mismos datos con nombres largos
(`lastPrice`, `priceChangePercent`), así que son dos formas distintas y cada
fuente tiene su propio normalizador. `miniTicker` **no trae la variación de
24 h**: se calcula `(c - o) / o`.

`!ticker@arr`, el stream agregado que la documentación describe, **acepta la
suscripción y no entrega un solo paquete** —comprobado 30 s en tres hosts—, igual
que `!bookTicker`. Por eso la tabla se alimenta de `!miniTicker@arr`. Ojo con el
nombre: el agregado `!bookTicker` está muerto, pero el individual
`<símbolo>@bookTicker` está vivo y es de donde sale el caudal del proyecto. Lo
que pinta es la columna de spread: 0,0 pb en BTCUSDT y 25 pb en un par dormido.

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

El caudal se mueve con `?streams=N`, que es cuántos pares líquidos se calientan
con `@trade` y `@bookTicker`. Hace falta para medir: a pleno caudal la
comparación no da una tabla, da un «va» contra un «no responde».

**A caudal bajo** —`?streams=0`, solo `!miniTicker@arr`, unos 50 mensajes por
segundo—, que es donde los dos modos siguen vivos:

| ~50 msg/s | Market Tape | `?render=full` |
| --- | --- | --- |
| Filas en el DOM | **29** | 741 |
| Peor tecla (Event Timing) | **24 ms** | 40 ms |
| Peor cuadro del vaciado, mediana | **0,70 ms** | 1,00 ms |
| Tareas de más de 50 ms | 0 | 0 |

**A caudal normal** —los 200 pares de siempre, 1.440 mensajes por segundo de
mediana y picos de 3.904—:

| ~1.440 msg/s | Market Tape | `?render=full` |
| --- | --- | --- |
| Filas en el DOM | **29** | 741 |
| Peor tecla | **24 ms** | — |
| Peor cuadro del vaciado, mediana | **0,80 ms** | — |
| Peor cuadro del vaciado, pico | **1,10 ms** | — |
| Tareas de más de 50 ms | **0** | — |
| CLS mientras se usa | **0,0001** | — |

Los guiones no son pereza: **la versión ingenua deja de responder**. Con la tabla
entera en el DOM y un render por mensaje, el hilo principal no suelta el control;
Chrome no ejecuta un script de medición en 45 segundos ni llega a capturar la
pantalla. Pasa ya con 25 pares. Ese es el resultado honesto a ese caudal, y dice
más que un número: a 1.440 mensajes por segundo lo ingenuo no se degrada, se
muere, mientras el otro modo gasta 1,1 ms en su peor cuadro de los 16 que tiene.

Chrome sobre Windows 11, series seguidas para que el mercado fuera el mismo. Y
una cosa que las tablas no dicen, porque un número sin su letra pequeña es
publicidad:

- **A 50 mensajes por segundo, la versión ingenua también vale.** La diferencia
  son 16 ms de tecla, y ninguno de los dos produce una sola tarea larga. Quien
  escribe la versión fácil y la prueba con un stream no se encuentra ningún
  problema, y tiene razón hasta que el caudal sube. Esa es la mitad honesta de la
  demostración: esto no es más rápido en una pantalla cualquiera, es lo que sigue
  en pie cuando entran mil quinientos mensajes por segundo.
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
que se movió, porque el buffer ya lo fundió por símbolo. Medido: cinco segundos
en pausa con 1.060 mensajes por segundo entrando, y el segundo en que se reanuda
sigue costando **0,80 ms** de peor cuadro. No hay avalancha porque lo que se
acumula no son cinco mil mensajes, es un parche por símbolo que se movió.

En pausa la insignia lo dice con todas las letras: un tablero congelado con el
punto verde sería justo la mentira que el proyecto promete no contar.

La **ficha del par** cierra el proyecto con la parte que casi nadie implementa
bien: el **libro local**. `@depth@100ms` no manda el libro, manda lo que cambió,
y juntarlo con la foto REST tiene cuatro reglas —tirar lo anterior a la foto,
empalmar con ella por número de secuencia, encadenar cada mensaje con el
anterior y borrar el escalón cuando la cantidad llega a cero—. Saltárselas no da
un error: da un libro que se desvía poco a poco del real y que nadie nota hasta
ver un spread negativo. Por eso vive en `market/book.ts`, con ocho pruebas de
números y sin socket, y por eso un hueco en la secuencia **tira el libro y pide
otra foto** en vez de remendarlo.

Y es también donde se demuestra lo que faltaba: la ficha **pide y suelta**
suscripciones. Al abrirla entra `@trade` y `@depth@100ms` de su símbolo; al
cerrarla salen. Comprobado espiando el socket en el navegador —`UNSUBSCRIBE` al
cerrar, `SUBSCRIBE` del siguiente al abrir—, porque el tope de Binance son 1.024
streams por conexión y un fallo así aparecería media hora después de su causa.

La **gráfica de la ficha** es la misma decisión aplicada a otra pantalla: no se
construye acumulando el stream, porque el almacén guarda el último precio de
cada símbolo y no una serie —guardar una por los 3.167 símbolos sería memoria y
trabajo por mensaje para dibujar uno—. Se pide la última hora por REST al abrir
la fila y se queda quieta; el precio vivo que la acompaña es una celda suscrita
a su clave, como las de la tabla. Medido con 1.076 mensajes por segundo
entrando: **cero mutaciones en el SVG** en seis segundos, mientras la celda del
precio mutaba catorce veces.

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

node scripts/sondeo-binance.mjs 200 book    # la palanca del caudal: 944 msg/s
node scripts/sondeo-binance.mjs 200 trade   # las operaciones: ~130 msg/s
node scripts/sondeo-binance.mjs 200 depth   # la profundidad: 379 msg/s
```

Node 22. El alias `@/` apunta a `src/`. Las pruebas viven junto a lo que
prueban.

## Stack

React 19 · TypeScript · Vite 8 · Tailwind v4 · Vitest + Testing Library ·
Netlify, publicado solo en cada push a `main`:
[market-tape-bit.netlify.app](https://market-tape-bit.netlify.app/).

---

Quinto proyecto del portafolio de Guillermo López Vargas.
