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

Verificado contra la API en vivo el 25 de diciembre de 2026, no citado de
memoria. Lo que había aquí antes no era correcto; lo que sigue sí.

| Para qué | Fuente | Qué entrega |
| --- | --- | --- |
| Foto inicial y resync | `GET api.binance.com/api/v3/ticker/24hr` | El universo completo: **3.779 símbolos** y **1,9 MB** sin filtrar. Con precio de verdad hay **3.167**: los otros 612 son pares retirados que llegan con todo a cero. En USDT, 741 |
| La gráfica de la ficha | `GET api.binance.com/api/v3/klines` | Una hora en velas de un minuto: 60 puntos, peso 2 por petición contra un tope de 6.000 por minuto. Se pide al abrir una fila |
| Refresco de la tabla | `wss://stream.binance.com:9443/ws/!miniTicker@arr` | Un paquete **por segundo** con los símbolos que se movieron: **~54 por paquete**, ~41 actualizaciones/s, 435 símbolos distintos en 30 s |
| El caudal de verdad | `<símbolo>@bookTicker` | Mejor compra y mejor venta cada vez que cambian: **944 mensajes/s con 200 pares**, medido el 28 de diciembre |
| Las operaciones | `wss://stream.binance.com:9443/ws/<símbolo>@trade` | Cada cruce individual, **sin límite de frecuencia**. BTCUSDT ~15/s, ETHUSDT ~10/s, XRPUSDT ~0,7/s |
| Profundidad | `<símbolo>@depth@100ms` | **379 mensajes/s con 200 pares**, sondeado el mismo minuto que el libro |

Los campos del stream llegan con claves de una letra y **todos como texto**: `s`
símbolo, `c` último precio, `o` apertura de 24 h, `h`/`l` máximo y mínimo, `v`
volumen, `q` volumen en moneda de cotización. El REST entrega **los mismos datos
con nombres largos** —`lastPrice`, `priceChangePercent`, `highPrice`,
`openPrice`—, así que son dos formas distintas y cada fuente necesita su propio
normalizador, no uno compartido.

`miniTicker` **no trae la variación de 24 h**: no hay `P`. Se calcula
`(c - o) / o` en el camino caliente, igual que el resto de conversiones a
número.

En la terminal, el `!` de `!miniTicker@arr` tiene significado en bash: la URL va
entre comillas simples.

### El stream que la documentación promete y no existe

`!ticker@arr` **acepta la suscripción y no entrega un solo paquete.** Binance
responde `{"result":null}`, el stream aparece en `LIST_SUBSCRIPTIONS`, y
después: nada. Comprobado 30 s en `stream.binance.com:9443`, en `:443` y en
`data-stream.binance.vision`, con `!miniTicker@arr` entregando 1 paquete/s por
la misma conexión —así que no es el país, ni la conexión, ni el cliente: es el
stream. `!bookTicker` se comporta igual. Los agregados de todo el mercado están
retirados salvo `!miniTicker@arr`; el `@ticker` individual sí responde, 1/s.

### El matiz que cambia el diseño

La tabla no puede alimentarse de un único stream agregado, porque el único que
queda vivo entrega ~41 actualizaciones por segundo y React 19 agrupa los
`setState` del mismo tick: la versión ingenua sobreviviría a eso sin despeinarse,
y alguien técnico lo notará.

El caudal honesto se arma sumando suscripciones, que es lo que de verdad
dimensiona el buffer. Medido:

| Montaje | Actualizaciones de precio por segundo |
| --- | --- |
| Solo `!miniTicker@arr` | ~41 |
| 5 `@trade` de pares líquidos | ~30 |
| `!miniTicker@arr` + 200 `@trade` | mediana **131**, p95 **321**, pico **372** |
| `@depth@100ms` × 200 símbolos | **379**, mediana 454 |
| **`@bookTicker` × 200 símbolos** | **944**, mediana 847, pico **2.368** |
| Lo que monta el proyecto (`@trade` + `@bookTicker` × 200) | mediana **1.440**, pico **3.904** en el navegador |

De ahí salen dos consecuencias para el código. La primera: el tope de Binance es
de **1.024 streams por conexión** y **5 mensajes entrantes por segundo**, así que
las suscripciones van en pocos lotes grandes, no una por símbolo. La segunda: la
palanca que sostiene el titular de «mil por segundo» es **`@bookTicker`**, y no
la profundidad como suponía este plan.

Ese cambio no fue una preferencia, fue lo que permitió no hacer trampa. El stream
diferencial de profundidad obliga a mantener un libro local con foto REST y
control de secuencia para que sus mensajes signifiquen algo; sin eso, el parseo
los tira y la medición contaría mensajes que el proyecto no procesa. `@bookTicker`
entrega **lo alto del libro ya correcto**, trae el símbolo dentro —así que sirve
sobre `/ws` con `SUBSCRIBE`, sin cambiar de endpoint— y mide más del doble. Y lo
que llega se pinta: la columna de spread. La profundidad vuelve a su sitio, la
escalera de la fase 5.

### Por qué cripto y no acciones

La cripto cotiza las 24 horas, todos los días. La bolsa cierra a las tres de la
tarde, los fines de semana y los feriados. Si un reclutador abre el enlace un
domingo por la noche —que es cuando la gente revisa portafolios— un tablero de
acciones está congelado, todo en cero, y parece roto. Finnhub o Alpaca darían
acciones gratis; por eso no sirven aquí.

## Fases

El orden importa: cada fase deja algo que ya se puede enseñar, así el proyecto
es publicable aunque se pare a la mitad.

- [x] **Fase 0 — Andamiaje.** Vite + React 19 + TS, Tailwind v4, ESLint, Vitest
      con jsdom, alias `@/`, scripts. Repo en GitHub, CI en GitHub Actions
      —lint, tipos, pruebas y build—, `netlify.toml` y los cuatro endpoints
      verificados contra la API en vivo. **Cerrada del todo:** el repo ya está
      conectado en el panel de Netlify, como los otros cuatro proyectos, y cada
      push a `main` publica el sitio en
      [market-tape-bit.netlify.app](https://market-tape-bit.netlify.app/).
- [x] **Fase 1 — La tubería.** Conexión a `!miniTicker@arr` *y* a un puñado de
      streams `@trade`, foto inicial por REST, buffer vaciado por
      `requestAnimationFrame`, almacén externo y una tabla corta de treinta
      filas. Sin virtualizar todavía. Dos normalizadores desde el primer día,
      uno por fuente, porque el REST y el stream no traen la misma forma.
      *Queda enseñable: precios reales moviéndose en pantalla.*
- [x] **Fase 2 — La tabla larga.** Virtualización propia sobre alto de fila
      fijo, suscripción por clave en cada celda, filtro instantáneo y orden por
      columna, más teclado con `tabindex` móvil y `aria-sort`. Medido en el
      navegador: 741 filas declaradas, **28 en el DOM**, barra de scroll de
      20.748 px exactos.
      *Queda enseñable: los 804 pares en USDT con scroll fluido. Aquí deja de
      ser un demo.*
- [x] **Fase 3 — La realidad.** Reconexión con espera creciente —1, 2, 4, 8,
      16, 30 s, con un cuarto de azar para que mil navegadores no reintenten a
      la vez y se estrellen contra el tope de conexiones por IP—, resync por
      REST al volver, respaldo de Kraken y el estado de la conexión visible con
      su cuenta atrás. El feed prueba las fuentes en orden, salta a la siguiente
      cuando una agota sus ocho intentos, y cuando no queda ninguna lo dice y
      ofrece reintentar a mano.
      *Queda enseñable: apagas el wifi y el tablero se comporta.*
- [x] **Fase 4 — La prueba.** Hecho: el cronómetro del vaciado con ventana de un
      segundo, `web-vitals` cableado, la lectura de `?render=full`, el panel de
      cifras a 1 Hz y las pruebas del almacén, del buffer y de la ventana
      visible. Y el **botón de pausa**, que congela la cinta para poder leer una
      fila: vive en el feed y no en los componentes —pausar es dejar de vaciar el
      buffer, no dejar de pintar—, al reanudar entrega un solo lote porque el
      buffer ya fundió por símbolo, retiene la foto que llegue durante la pausa
      —no pasa por el buffer, así que era lo único que podía colarse por
      debajo— y se deshace al cambiar de fuente, porque los pares congelados no
      existen en el universo de Kraken. La insignia lo dice con todas las
      letras: un tablero congelado con el punto verde rompería el criterio más
      visible del proyecto.
      Y **la comparación en vivo**, ya medida y escrita en el README: build de
      producción, los dos modos seguidos, 29 filas en el DOM contra 741, el peor
      cuadro de 0,70 ms contra 3,70 y la peor interacción de 24 ms contra 104.
      Esa medición obligó a corregir el propio `?render=full`: solo cambiaba
      cuándo se vacía el buffer, y así los dos modos daban lo mismo porque la
      celda seguía suscrita por clave y la ventana seguía limitando el render a
      29 filas. Ahora el modo apaga las dos decisiones a la vez.
      Y el **caudal de verdad**, que era lo que faltaba: 200 pares de
      `@bookTicker` junto a sus `@trade` dan **1.440 mensajes por segundo de
      mediana y picos de 3.904** en el navegador. Ahí el tablero gasta 1,1 ms en
      su peor cuadro de 16 y responde a la tecla en 24 ms, y el modo ingenuo
      **deja de responder**: con las 741 filas en el DOM y un render por mensaje,
      Chrome no ejecuta un script en 45 s. Por eso existe `?streams=N`, para
      poder comparar a un caudal donde los dos vivan.
      La palanca no fue `@depth@100ms` como suponía este plan: el stream
      diferencial obliga a mantener un libro local para que sus mensajes
      signifiquen algo, y medir con mensajes que el parseo tira habría sido un
      truco. `@bookTicker` mide más del doble —944 contra 379—, trae el símbolo
      dentro y entrega un dato correcto que además se pinta, en la columna de
      spread. La profundidad vuelve a la fase 5, que es donde hay una escalera
      que dibujar.
      *Queda enseñable: los números que respaldan la palabra «rendimiento».*
- [x] **Fase 5 — El detalle.** Cerrada. La ficha se abre con clic o con Entrar
      y enseña tres cosas que llegan por tres caminos distintos: la **última
      hora** por REST, el **precio vivo** suscrito por clave, y la **cinta de
      operaciones** y el **libro** por el stream. Al abrirse pide `@trade` y
      `@depth@100ms` de su símbolo y al cerrarse los suelta —comprobado en el
      navegador espiando el socket: `UNSUBSCRIBE` al cerrar, `SUBSCRIBE` del
      nuevo al abrir—, que era lo que esta fase tenía que demostrar.

      Dos cosas que salieron al hacerla y no estaban en el plan:
      - **El libro local es la pieza difícil, y está aparte.** `market/book.ts`
        junta la foto REST con las diferencias de `@depth@100ms` siguiendo las
        cuatro reglas de Binance —tirar lo viejo, empalmar con la foto,
        encadenar por número de secuencia, borrar en cantidad cero—, y denuncia
        el hueco en vez de remendarlo: un libro con un tramo perdido no da
        error, da precios que no existen. Ocho pruebas con números, sin socket.
      - **La cinta destapó un fallo de verdad.** Con la clave compuesta por
        hora, precio y cantidad —ETHUSDT cruza operaciones idénticas en el mismo
        milisegundo— React dejaba de reconciliar la lista y acumulaba nodos:
        1.003 `<li>` vivos para cincuenta operaciones, creciendo sin parar. Se
        arregló conservando el identificador que Binance ya manda y entregando
        una copia inmutable, porque el almacén muta ese array en sitio.

      Y la pausa también congela la escalera y la cinta: el libro se aplica
      **dentro del vaciado**, no al llegar. Un tablero «congelado» con el libro
      moviéndose sería la misma mentira que la insignia promete no contar.
      Dos piezas de esta fase llegaron antes que ella, por si alguien las busca:
      - La **gráfica** se hizo antes que el resto de la fase y por REST
        (`api/v3/klines`), no acumulando el stream: el almacén guarda el último
        precio de cada símbolo, no una serie, y guardar una por los 3.167 sería
        memoria y trabajo por mensaje para dibujar uno. Comprobado con 1.076
        mensajes por segundo entrando: **cero mutaciones en el SVG** mientras la
        celda del precio vivo mutaba catorce veces.
      - La **profundidad** volvió a ser lo que siempre fue, la escalera del
        detalle, cuando la fase 4 midió que la palanca del caudal es
        `@bookTicker` y no `@depth@100ms`.
      *Era lo primero que se recortaba si el tiempo apretaba; no hizo falta.*
- [x] **Fase 6 — El portafolio.** El Pokédex salió de
      `src/data/projects.ts` y en su sitio está la tarjeta de Market Tape, con
      `eyebrow: 'Tiempo real · Rendimiento'` y un `highlight` por cada uno de
      los cuatro problemas, todos con su número medido. La introducción de la
      sección nombra ahora el caudal de tiempo real entre lo que los proyectos
      obligan a resolver, y el `PLAN.md` del portafolio dice por qué salió el
      Pokédex: era el ejercicio heredado de un curso y el único cuya decisión de
      estado no era propia. El `README.md` de allá no nombraba proyectos, así
      que no había nada que tocar.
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

Hecho, con los resultados repartidos por el documento:

- [x] **Confirmar los tres endpoints y los nombres de campo.** Uno de los tres
      no entrega datos y los nombres eran otros. Ver «De dónde salen los datos».
- [x] **Mirar un mensaje real antes de diseñar el almacén.** Hecho desde Node
      con `WebSocket`, que es más rápido de iterar que la consola del navegador.
- [x] **Comprobar desde qué países responde Binance.** Desde México responden
      tanto el REST como el stream, sin clave y sin bloqueo. El respaldo de
      Kraken se queda en la fase 3; no hace falta adelantarlo.
- [x] **Medir el intervalo real de `@trade`.** Entre 0,7 y 15 mensajes por
      segundo según el par. El buffer se dimensiona con la tabla de «El matiz
      que cambia el diseño», no con una suposición.

Las cuatro se midieron con `scripts/sondeo-binance.mjs`, que queda en el repo:
Binance ya retiró dos streams sin tocar su documentación, así que estas cifras
hay que poder rehacerlas y no solo citarlas.

## Decisiones abiertas

- **Idioma de la interfaz.** `index.html` está en `lang="es"`, como el
  portafolio. El portafolio tiene pendiente su versión en inglés; cuando llegue,
  esto se decide de una vez para los dos.

## Decisiones cerradas por el camino

- **Ordenar por precio.** Era la decisión abierta de este plan y se resolvió tal
  y como proponía: el índice filtrado y ordenado se recalcula **dentro del mismo
  `flush`**, una vez por cuadro, y vive en el almacén junto a los precios. Dos
  afinaciones que no estaban en la propuesta y hicieron falta al medir: el valor
  por el que se ordena se calcula una vez por símbolo en lugar de dentro del
  comparador, y `buildIndex` **devuelve la misma referencia cuando el orden no
  cambia**, que es lo que impide que un precio que no mueve a nadie de sitio
  despierte a la tabla. De 2,36 ms a 0,60 ms de mediana.
- **La palanca del caudal.** El plan daba por hecho `@depth@100ms`; la medición
  dijo `@bookTicker`, 944 mensajes por segundo contra 379. Ver «El matiz que
  cambia el diseño».
