# Market Tape

Pantalla de precios de mercado en vivo. Miles de instrumentos actualizándose
solos sin que la interfaz se trabe, con datos públicos de Binance y sin backend.

Quinto proyecto del portafolio de Guillermo López Vargas
(`C:\Users\maste\Documents\my-profile`), donde **ya sustituyó al Pokédex**: la
tarjeta vive en el `src/data/projects.ts` de ese repo.
El plan completo —decisiones, fases y pendientes— está en [PLAN.md](./PLAN.md);
léelo antes de proponer nada.

Estado actual: **las seis fases cerradas**. Lo que queda son mejoras, no plan:
las de `my-profile` —responsive fino, WCAG, versión en inglés— y la decisión
abierta del idioma.

`npm run dev` enseña los 741 pares contra USDT con scroll fluido, filtro
instantáneo, orden por columna, teclado, botón de pausa y la ficha del par
—gráfica de la última hora, cinta de operaciones y libro— al pulsar una fila; si Binance no responde
—está bloqueado en EE. UU. y la conexión sale del navegador del visitante— el
feed cae solo a Kraken y enseña sus 622 pares contra USD; y si la conexión se
corta, reconecta con espera creciente y pide la foto otra vez al volver. El
caudal real son 200 pares de `@trade` + `@bookTicker`: **1.440 mensajes por
segundo de mediana**, picos de 3.904, y el peor cuadro del vaciado en 1,1 ms de
los 16, mientras `?render=full` deja de responder. El sitio está publicado en
[market-tape-bit.netlify.app](https://market-tape-bit.netlify.app/) y cada push
a `main` lo republica solo.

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

Las pruebas van junto a lo que prueban (`format.test.ts` al lado de
`format.ts`), como en el portafolio. Si `src/` se quedara sin ningún
`*.test.ts(x)`, Vitest sale con error: es correcto, y la CI lo trata como
fallo.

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

## Mapa del código

Casi todo son contratos: tipos e interfaces con el porqué de cada frontera, sin
cuerpo. La fase 1 rellena los cuerpos **en su sitio**, sin mover archivos. No hay
stubs que lancen excepciones porque `noUnusedParameters` y
`@typescript-eslint/no-unused-vars` están activos: un stub con parámetros sin
usar rompe tipos y lint a la vez.

| Archivo | Qué es |
| --- | --- |
| `market/types.ts` | El dominio: `Quote`, `QuotePatch`, `Trade`, `ConnectionState`, `Sort`, `Filter` |
| `market/binance/wire.ts` | Lo que llega por el cable, con las claves de una letra. No sale de `binance/` |
| `market/binance/endpoints.ts` | URLs, nombres de stream —`@bookTicker` incluido— y los topes. **Implementado** |
| `market/binance/schema.ts` | El Zod de la foto REST, único sitio que valida. **Implementado** |
| `market/binance/snapshot.ts` | La foto y el resync: de texto validado a `Quote[]`. **Implementado** |
| `market/binance/history.ts` | La última hora por REST para la gráfica, validada con Zod. **Implementado** |
| `market/binance/depth.ts` | La foto del libro por REST, sin la cual el stream diferencial no significa nada. **Implementado** |
| `market/book.ts` | El libro local: foto más diferencias, con las cuatro reglas de secuencia. **Implementado** |
| `market/binance/parse.ts` | El parseo del camino caliente, a mano y sin validar. **Implementado** |
| `market/binance/socket.ts` | El transporte: lotes de `SUBSCRIBE`. **Implementado**, sin reconexión (fase 3) |
| `market/transport.ts` | La interfaz que deja convivir a las dos fuentes sin que el almacén se entere |
| `market/reconnect.ts` | La espera creciente con azar, compartida por las dos fuentes. **Implementado** |
| `market/kraken/endpoints.ts` | Catálogo, socket v2 y la traducción de nombres. **Implementado** |
| `market/kraken/wire.ts` | Lo que manda Kraken: números de verdad, no texto |
| `market/kraken/pairs.ts` | El catálogo de pares, porque Kraken no tiene stream de todo el mercado. **Implementado** |
| `market/kraken/parse.ts` | Foto y actualizaciones del mismo canal. **Implementado** |
| `market/kraken/socket.ts` | El transporte del respaldo. **Implementado** |
| `market/buffer.ts` | Acumula por símbolo y vacía una vez por cuadro. **Implementado** |
| `market/store.ts` | El almacén externo: suscripción por clave. Es el proyecto. **Implementado** |
| `market/sort.ts` | El índice filtrado y ordenado, recalculado dentro del vaciado. **Implementado** |
| `market/feed.ts` | El cableado y los dos interruptores: `?render=full` y la pausa. **Implementado** |
| `lib/virtual.ts` | La ventana visible: una división y un `translateY`. **Implementado** |
| `lib/sparkline.ts` | La gráfica reducida a aritmética: un `path` de SVG y los extremos. **Implementado** |
| `lib/format.ts` | Precios, porcentajes, volúmenes y el spread en puntos básicos, con los `Intl` cacheados. **Implementado** |
| `config.ts` | Las perillas con su porqué, `readRenderMode` para `?render=full` y `readStreamCount` para `?streams=N`. **Implementado** |
| `metrics/frameMeter.ts` | El cronómetro del vaciado: ventana de un segundo, peor cuadro y mediana. **Implementado** |
| `metrics/vitals.ts` | INP, CLS y LCP del navegador. **Implementado** |

Del lado de React, el reparto responde a una sola decisión: **la celda se
suscribe, la fila no.** `getSnapshot` devuelve un número, así que la celda del
volumen compara su número y no renderiza cuando lo único que se movió fue el
precio. Suscribir la fila renderizaría sus cinco celdas en cada llegada.

| Archivo | Qué es | Se suscribe a |
| --- | --- | --- |
| `components/MarketProvider.tsx` | Donde React toca el caudal. **Implementado** (el contexto vive en `marketContext.ts`) | — |
| `components/QuoteCell.tsx` | **El único componente suscrito al caudal. Implementado** | Un campo de un símbolo |
| `components/TapeRow.tsx` | Fila tonta con `memo`: no sabe su precio. **Implementado** | — |
| `components/TapeTable.tsx` | Contenedor con scroll, espaciador y ventana visible. **Implementado** | El índice |
| `components/TapeHeader.tsx` | Columnas y orden, con `aria-sort`. **Implementado** | — |
| `components/FilterBar.tsx` | Filtro y moneda de cotización, sin rebote. **Implementado** | — |
| `components/ConnectionBadge.tsx` | Vivo, mudo, reconectando o caído. **Implementado** | El estado de conexión |
| `components/TableStatus.tsx` | Cargando, sin resultados o sin fuente. **Implementado** | — |
| `components/StatsPanel.tsx` | Las cifras de la fase 4, a 1 Hz. **Implementado** | Las estadísticas |
| `components/PauseButton.tsx` | El interruptor de la pausa, con `aria-pressed`. **Implementado** | Si está en pausa |
| `components/SymbolDetail.tsx` | Ficha del instrumento: pide y **suelta** las suscripciones del símbolo. **Implementado** | — |
| `components/Sparkline.tsx` | Dibujo puro de la última hora, con texto alternativo. **Implementado** | — |
| `components/TradeTape.tsx` | La cinta de operaciones: lo único que no coalesce. **Implementado** | Las operaciones |
| `components/DepthLadder.tsx` | La escalera, con la barra del acumulado. **Implementado** | — |
| `components/TradeTape.tsx` | La cinta de operaciones: lo único que no coalesce | Las operaciones |
| `hooks/useMarketStore.ts` | El feed y el almacén desde el contexto. **Implementado** | — |
| `hooks/useQuoteField.ts` | El `useSyncExternalStore` de la celda. **Implementado** | Un campo |
| `hooks/useVisibleIndex.ts` | El orden ya filtrado. **Implementado** | El índice |
| `hooks/useVirtualWindow.ts` | Convierte el scroll en un render por cuadro. **Implementado** | — |
| `hooks/useConnectionState.ts` | Estado de conexión. **Implementado** (el reloj de la frescura vive en la insignia) | — |
| `hooks/useStoreStats.ts` | Las cifras, a 1 Hz. **Implementado** | Las estadísticas |
| `hooks/usePaused.ts` | Un booleano: si la cinta está congelada. **Implementado** | La pausa |
| `hooks/useBruteForce.ts` | El modo ingenuo de `?render=full` y su contador. **Implementado** | «Algo cambió», solo en `full` |
| `hooks/useTrades.ts` | Las operaciones del símbolo abierto. **Implementado** | Las operaciones |
| `hooks/useOrderBook.ts` | El libro del símbolo abierto, publicado por el feed. **Implementado** | El libro |
| `hooks/usePriceHistory.ts` | La historia del símbolo abierto: pedir, cancelar, contar qué pasó. **Implementado** | — |
| `hooks/useRowNavigation.ts` | Teclado sobre una tabla virtualizada. **Implementado** | — |

Ya no queda nada por existir: las seis fases están cerradas. Lo último que
entró fue la ficha, y con ella la única parte de la arquitectura que faltaba por
demostrar —que las suscripciones se sueltan—.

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
- **De los 3.779 símbolos de la foto, 612 vienen con todo a cero** —pares
  retirados como BCCBTC, con `count` en 0 y un `closeTime` de hace días—.
  `quoteFromTicker` los descarta: un cero no es un precio bajo, es la ausencia de
  precio. Quedan 3.167, de los cuales 741 son pares USDT. Consecuencia: el
  almacén recibirá parches del stream de símbolos que no están en la foto y
  tiene que ignorarlos sin romperse.
- **El parseo da por hecho el endpoint `/ws` con `SUBSCRIBE`.** Con
  `/stream?streams=` cada mensaje viene envuelto en `{ stream, data }` y
  `parseMessage` devolvería `null` para todo **sin un solo error**: pantalla
  quieta y socket conectado. Hay una prueba que fija ese comportamiento.
- **El buffer no ahorra actualizaciones, ahorra despertares.** Medido con caudal
  sintético: 1.000 msg/s durante 10 s con 200 pares dan 10.000 despertares sin
  buffer y **625** con él, pero las actualizaciones de celda solo bajan de 10.000
  a 7.893. Fundir dos precios del mismo par ahorra poco cuando el caudal está
  repartido —0 % fundido con 2.000 pares, 30 % con 20—, porque dos mensajes del
  mismo símbolo rara vez caen en el mismo cuadro. No presumas del número
  equivocado: el factor de 16 está en cuántas veces hay que reaccionar.
- **`quoteVolume` está en la moneda de cotización, así que no se pueden
  comparar pares de monedas distintas.** Con la tabla sin filtrar, las primeras
  filas eran TONIDR y BTCIDR: 894 millones de rupias son unos 55.000 dólares y
  ordenaban por encima de BTCUSDT. Por eso el filtro por defecto es `USDT`. No es
  cosmético: la perilla del caudal se suscribe a los más líquidos **del índice**,
  así que sin el filtro abría doscientos streams `@trade` de pares que operan
  una vez cada varios minutos —47 mensajes por segundo en vez de 265—.
- **Ninguna celda puede partir en dos líneas.** El alto de fila fijo es la
  premisa de la que cuelga toda la virtualización, y basta una variación como
  «+23,35 %» en una columna estrecha para que esa fila mida 42 px en vez de 28 y
  la ventana se desalinee del contenido. De ahí el `white-space: nowrap` de
  `.tape-row > *` y los anchos de columna fijos, que además son lo que deja el
  CLS en 0,0002 **mientras la tabla se usa**. El CLS de la carga no es cero:
  son 0,011, y los pone el momento en que el aviso de «cargando» deja sitio a la
  tabla. Medido, no supuesto.
- **El foco del teclado no puede decidirse mirando dónde está el foco.** Al
  saltar con `Fin` a la fila 740 de 741, la fila que lo tenía se desmonta al
  salir de la ventana y el foco cae al `body`. Por eso `useRowNavigation` cuenta
  peticiones de foco y la tabla las consume **solo cuando la fila ya existe**,
  reintentando cuando la ventana se mueve.
- **El catálogo de Kraken y su socket no hablan el mismo idioma.** `AssetPairs`
  devuelve `wsname: "XBT/USD"`, pero la v2 del socket renombró bitcoin a `BTC` y
  dogecoin a `DOGE`, y rechaza los nombres viejos con «Currency pair not
  supported». Son 2 rechazos de 625 y justo los dos pares que alguien buscaría
  primero.
- **La foto de Kraken llega por el socket, no por REST.** Un mensaje `snapshot`
  por símbolo al suscribirse. Tratarla como parches dejaría el almacén vacío,
  porque un parche de un símbolo desconocido se tira: por eso existe el evento
  `snapshot` y el feed lo siembra en vez de meterlo en el buffer.
- **Cada fuente cotiza contra otra moneda:** Binance contra USDT, Kraken contra
  USD. El feed cambia el filtro por defecto al activar la fuente; si no, caer al
  respaldo dejaría la tabla vacía con la insignia en verde, que es la peor
  combinación posible porque parece que funciona.
- **Abandonar una fuente le deja el estado congelado.** Cuando el feed desiste
  de una y pasa a la siguiente, la abandonada se queda diciendo lo último que
  dijo, que suele ser «conectando». Con las dos caídas, la insignia se quedaba
  en «Conectando…» para siempre. Por eso el feed guarda un estado propio de
  «se acabaron las fuentes» —y lo guarda, no lo recalcula, porque quien lo lee
  compara por identidad—.
- **La insignia no puede prometer «la última foto buena» si nunca llegó
  ninguna**, ni nombrar una sola fuente cuando fallaron las dos. Son dos
  mentiras pequeñas y las dos aparecieron al probar con la red caída, no
  leyendo el código.
- **El agregado `!bookTicker` está muerto; el individual no.** Son dos streams
  distintos con el mismo nombre dentro: `!bookTicker` acepta la suscripción y no
  entrega nada, como `!ticker@arr`, pero `<símbolo>@bookTicker` entrega 944
  mensajes por segundo con 200 pares —medido— y es la palanca del caudal del
  proyecto. Dar el individual por muerto junto al agregado habría dejado la
  fase 4 sin caudal que enseñar.
- **El parche del libro llega sin hora, y eso toca al almacén.** `@bookTicker` no
  manda `E`, así que su `updatedAt` va en **cero**: poner la hora de llegada
  ataría el reloj de la cotización al del navegador, que puede ir por delante del
  de Binance y haría que el almacén descartara precios buenos. Por eso el almacén
  se queda con la **mayor** de las dos horas en vez de con la del parche; sin eso
  el reloj retrocedería mil veces por segundo y el resync pisaría datos nuevos
  con la foto.
- **El «antes» de `?render=full` tiene que apagar las dos decisiones, no una.**
  Durante mucho tiempo el flag solo cambiaba *cuándo* se vacía el buffer, y
  medido en el navegador los dos modos daban lo mismo —24 ms de peor
  interacción, cero tareas largas— porque las celdas seguían suscritas por clave
  y la ventana visible seguía limitando el render a 29 filas. El antes de verdad
  renderiza el árbol con cada mensaje **y** pinta las 741 filas: ahí sí se
  separan, 104 ms contra 24.
- **Una lista de React sobre un array que el almacén muta se rompe en
  silencio.** La cinta de operaciones llegó a tener **1.003 `<li>` vivos para
  cincuenta operaciones**, creciendo sin parar. Dos causas que se tapaban entre
  sí: la clave estaba compuesta con hora, precio y cantidad —y ETHUSDT cruza
  operaciones idénticas en el mismo milisegundo—, y el array que el almacén
  entrega se muta en sitio con `push` y `splice`. Se arregló con el
  identificador que Binance ya manda (`t`, ahora `Trade.id`) y entregando una
  copia inmutable desde `useTrades`. La copia es de cincuenta referencias y solo
  del símbolo abierto.
- **El array de operaciones tampoco sirve como instantánea.** Su identidad no
  cambia nunca —se muta—, así que `useSyncExternalStore` no vería nada y la
  cinta se quedaría quieta con operaciones llegando. La instantánea es **la
  última operación**, que sí es un objeto nuevo por mensaje.
- **El libro se aplica dentro del vaciado, no al llegar.** Dos motivos: la pausa
  tiene que congelar también la escalera —si no, el tablero dice «congelado» con
  el libro bailando— y así se ordena una vez por cuadro en vez de diez veces por
  segundo.
- **Un hueco en la secuencia del libro no se remienda.** Si un mensaje de
  `@depth@100ms` no empieza donde acabó el anterior, el libro deja de ser de
  fiar: se tira y se pide otra foto. Un libro con un tramo perdido **no da
  error**, da precios que no existen, y eso es lo que lo hace peligroso.
- **La gráfica no se construye con el stream, y no es por pereza.** El almacén
  guarda el último precio de cada símbolo, no una serie: acumular una por los
  3.167 símbolos sería memoria y trabajo por mensaje para dibujar uno. La
  historia se pide por REST (`api/v3/klines`) al abrir la ficha y se queda
  quieta. Eso es además lo que deja la gráfica fuera del camino caliente:
  medido con 1.076 mensajes por segundo entrando, **cero mutaciones en el SVG**
  mientras la celda del precio vivo mutaba catorce veces. Si alguien la hace
  depender de los precios, el proyecto deja de cumplir lo que afirma en el
  componente más caro de pintar.
- **Las velas de `klines` llegan como arrays, no como objetos.** Es un formato
  posicional: `[horaApertura, apertura, máximo, mínimo, cierre, …]`. Por eso el
  Zod es una tupla con `rest` —describe las cinco primeras y acepta el resto— y
  por eso los índices viven en una sola función, `pointFromKline`. Un formato
  posicional es justo el que se rompe en silencio si cambia el orden.
- **La pausa tiene que retener también la foto.** Pausar es dejar de vaciar el
  buffer, pero la foto no pasa por el buffer —se siembra—, así que una
  reconexión en mitad de la pausa repintaba la tabla entera y la fila que
  alguien estaba leyendo daba justo el salto que la pausa existe para evitar.
  El feed la guarda y la aplica al reanudar, antes del buffer. La excepción es
  **cambiar de fuente**, que deshace la pausa a propósito: Kraken cotiza contra
  USD, así que los pares congelados dejan de existir y mantener la pausa dejaría
  la tabla vacía con el botón diciendo «Reanudar».
- **Topes de Binance:** 1.024 streams por conexión y 5 mensajes entrantes por
  segundo. Las suscripciones van en pocos lotes grandes, nunca una por símbolo.
- En la terminal, el `!` de `!miniTicker@arr` tiene significado en bash: la URL
  va entre comillas simples.
- Binance está bloqueado en algunos países, EE. UU. entre ellos. Como el sitio es
  front puro, la conexión sale del navegador de quien lo abre: hace falta el
  respaldo de Kraken y un estado de «sin conexión» que no parezca roto.
