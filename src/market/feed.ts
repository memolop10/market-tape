/**
 * El cableado: fuentes, foto, transporte, buffer y almacén en una sola pieza.
 *
 * Aquí vive la decisión que hace que el enlace funcione desde cualquier país.
 * Binance está bloqueado en varios —EE. UU. entre ellos— y la conexión sale del
 * navegador de quien abre la página, así que el proyecto no puede *saber* si su
 * fuente principal va a responder: tiene que intentarlo y, si no, pasar a la
 * siguiente. Eso es todo lo que hace `start()`.
 *
 * Y aquí viven los dos interruptores de la fase 4: `applyMode`, que es el
 * `?render=full`, y la pausa. Los dos en el mismo sitio y por el mismo motivo:
 * los dos deciden **cuándo se vacía el buffer**, que es la única palanca que
 * tiene este proyecto sobre el coste de pintar.
 */

import { WARM_STREAMS } from '@/config'
import { createFlushScheduler, createUpdateBuffer } from '@/market/buffer'
import { createQuoteStore, type QuoteStore } from '@/market/store'
import type { FetchHistory } from '@/market/binance/history'
import type { FetchSnapshot } from '@/market/binance/snapshot'
import type { Subscriptions, Transport, Unsubscribe } from '@/market/transport'
import type { ConnectionState, Quote, StreamEvent } from '@/market/types'

export type Feed = {
  readonly store: QuoteStore
  /**
   * Cómo se aplican los precios, para que la interfaz pueda preguntarlo.
   *
   * El modo se lee de la URL una sola vez, al crear el feed, y baja como
   * configuración: ningún componente vuelve a mirar `location.search`. La tabla
   * lo consulta para saber si tiene que renderizar como la versión ingenua.
   */
  readonly applyMode: ApplyMode
  start(): Promise<void>
  stop(): void
  setSubscriptions(next: Subscriptions): void
  /**
   * Vuelve a intentarlo desde la primera fuente.
   *
   * Lo pulsa una persona cuando ya se agotaron los reintentos automáticos. No
   * es lo mismo que `start()` aunque haga lo mismo: tiene su propio nombre
   * porque el botón que lo llama tiene que existir, y un botón llamado
   * «arrancar» en una pantalla ya arrancada confunde.
   */
  retry(): Promise<void>
  getConnectionState(): ConnectionState
  onConnectionChange(listener: (state: ConnectionState) => void): Unsubscribe

  /**
   * Cómo pedir la historia de un símbolo, o `null` si la fuente activa no la
   * sirve.
   *
   * Devuelve la función y no los datos a propósito: así React no se entera de
   * si manda Binance o Kraken —que es el motivo de que `transport.ts` sea una
   * interfaz— y la ficha solo tiene que preguntar si hay historia o no.
   */
  getHistoryFetcher(): FetchHistory | null

  /**
   * Congela lo que se ve, para poder leer una fila.
   *
   * Pausar es **dejar de vaciar el buffer**, no dejar de pintar: el socket sigue
   * abierto y los precios siguen entrando, así que reanudar no pierde nada ni
   * obliga a reconectar. Y no cae ninguna avalancha al volver porque el buffer
   * funde por símbolo: diez minutos en pausa dejan un parche por símbolo que se
   * movió, no diez minutos de mensajes.
   *
   * Está aquí y no en los componentes por la misma razón por la que el caudal no
   * pasa por React: si la pausa viviera en la tabla, los precios seguirían
   * llegando al almacén y cada celda seguiría despertándose para decidir no
   * pintarse. Congelar arriba es congelar de verdad.
   */
  pause(): void
  resume(): void
  isPaused(): boolean
  /**
   * Canal propio y no el de la conexión: el estado de conexión se compara por
   * identidad, así que meterle un campo más obligaría a crear un objeto nuevo
   * en cada lectura —justo el bucle que React denuncia—.
   */
  onPauseChange(listener: (paused: boolean) => void): Unsubscribe
}

/**
 * Cómo se aplican los precios.
 *
 * `buffered` es el proyecto: acumular y vaciar una vez por cuadro. `immediate`
 * es el antes que la fase 4 enseña tras `?render=full`, y se conserva a
 * propósito: una mejora de rendimiento sin su antes no se puede demostrar.
 */
export type ApplyMode = 'buffered' | 'immediate'

export type FeedSourceConfig = {
  transport: Transport
  /**
   * La foto, cuando la fuente la sirve por REST.
   *
   * Kraken no la trae: manda una por símbolo por el propio socket. Por eso es
   * opcional y no un hueco que rellenar con una función vacía.
   */
  fetchSnapshot?: FetchSnapshot
  /**
   * La historia de un símbolo, cuando la fuente la sirve.
   *
   * Opcional por lo mismo que `fetchSnapshot`: Kraken tiene su propio `OHLC` y
   * haría falta otro normalizador, así que hoy solo la trae Binance. Que sea
   * opcional es lo que permite a la ficha **decirlo** en vez de enseñar un
   * recuadro vacío cuando el respaldo está al mando.
   */
  fetchHistory?: FetchHistory
  /** Contra qué cotiza esta fuente: USDT en Binance, USD en Kraken. */
  quoteAsset: string
  /** Si abre streams de operaciones de los pares más líquidos. */
  warmTrades?: boolean
}

export type FeedOptions = {
  /** En orden de preferencia. La primera que responda se queda. */
  sources: readonly FeedSourceConfig[]
  applyMode?: ApplyMode
  warmStreams?: number
  store?: QuoteStore
}

export type CreateFeed = (options: FeedOptions) => Feed

/**
 * Cuánto se espera a que una fuente dé señales de vida antes de pasar a la
 * siguiente.
 *
 * Ocho segundos y no dos: desde un país donde Binance está bloqueado la conexión
 * no falla rápido, se queda colgada, y rendirse antes de tiempo mandaría a
 * Kraken a quien solo tenía una red lenta.
 */
const SOURCE_TIMEOUT_MS = 8_000

function waitForLive(transport: Transport): Promise<void> {
  return new Promise((resolve, reject) => {
    if (transport.getState().phase === 'live') {
      resolve()
      return
    }
    const timer = setTimeout(() => {
      off()
      reject(new Error(`${transport.source} no respondió a tiempo.`))
    }, SOURCE_TIMEOUT_MS)
    const off = transport.onStateChange((state) => {
      if (state.phase === 'live') {
        clearTimeout(timer)
        off()
        resolve()
      } else if (state.phase === 'offline') {
        clearTimeout(timer)
        off()
        reject(new Error(`${transport.source} cerró la conexión.`))
      }
    })
  })
}

export const createFeed: CreateFeed = ({
  sources,
  applyMode = 'buffered',
  warmStreams = WARM_STREAMS,
  store = createQuoteStore(),
}) => {
  const buffer = createUpdateBuffer()

  const flush = () => {
    const batch = buffer.drain()
    if (batch.patches.size === 0 && batch.trades.length === 0) return
    store.applyUpdates(batch)
  }

  const scheduler = createFlushScheduler(flush)
  let stopped = false
  let offEvent: Unsubscribe | null = null
  let offState: Unsubscribe | null = null
  let active: FeedSourceConfig | null = null

  /**
   * El estado que se enseña cuando ya no queda fuente que intentar.
   *
   * Hace falta porque abandonar una fuente le deja el estado congelado en lo
   * último que dijo, y lo último suele ser «conectando». Sin esto, con Binance y
   * Kraken caídos a la vez la insignia se quedaba en «Conectando…» para siempre
   * —exactamente la clase de mentira que el proyecto promete no contar—.
   *
   * Se guarda el objeto, no se recalcula: quien lo lee compara por identidad, y
   * devolver uno nuevo en cada llamada es el bucle que React denuncia.
   */
  let exhausted: ConnectionState | null = null
  const connectionListeners = new Set<(state: ConnectionState) => void>()

  let paused = false
  const pauseListeners = new Set<(paused: boolean) => void>()

  /**
   * La foto que llegó durante la pausa, si llegó alguna.
   *
   * La foto no pasa por el buffer —se siembra—, así que sin retenerla una
   * reconexión en mitad de la pausa repintaría la tabla entera y la fila que
   * alguien estaba leyendo daría el salto que la pausa existe para evitar. Se
   * guarda solo la última: son cotizaciones completas, no parches, y la vieja
   * no aporta nada.
   */
  let heldSnapshot: readonly Quote[] | null = null

  /** La foto, respetando la pausa. */
  function applySnapshot(quotes: readonly Quote[]) {
    if (paused) {
      heldSnapshot = quotes
      return
    }
    store.hydrate(quotes)
  }

  function setPaused(next: boolean) {
    if (paused === next) return
    paused = next

    if (paused) {
      // Se cancela el cuadro ya pedido. Sin esto, el vaciado en vuelo aplicaría
      // un último lote **después** de pulsar el botón, y lo que se ve daría el
      // salto justo en el momento de congelarlo.
      scheduler.stop()
    } else {
      // La foto retenida primero y el buffer después: la foto es la base sobre
      // la que se funden los parches, y al revés dejaría la tabla con los
      // precios del momento de la reconexión en vez de los de ahora.
      if (heldSnapshot) {
        store.hydrate(heldSnapshot)
        heldSnapshot = null
      }
      flush()
    }

    for (const listener of pauseListeners) listener(paused)
  }

  function currentState(): ConnectionState {
    return exhausted ?? (active ?? sources[0]).transport.getState()
  }

  function emitConnection() {
    const state = currentState()
    for (const listener of connectionListeners) listener(state)
  }

  // Se escuchan todas las fuentes desde el principio, no solo la activa:
  // durante el intento de la primera la interfaz tiene que poder contar lo que
  // pasa, y al saltar de fuente nadie debería tener que volver a suscribirse.
  const offRelay = sources.map((source) =>
    source.transport.onStateChange(() => {
      if (exhausted) return
      emitConnection()
    }),
  )

  const onEvent = (event: StreamEvent) => {
    // La foto no pasa por el buffer: se siembra. Un parche de un símbolo que el
    // almacén no conoce se tira, así que si la foto se fundiera con los precios
    // la tabla se quedaría vacía para siempre.
    if (event.type === 'snapshot') {
      applySnapshot(event.quotes)
      return
    }

    if (event.type === 'quotes') {
      for (const patch of event.patches) buffer.push(patch)
    } else if (event.type === 'trade') {
      // Aquí, y no en el parseo: una operación mueve el último precio de la
      // tabla **y** es una línea de la cinta. El parseo dice qué llegó; esta es
      // la capa que decide qué se hace con ello.
      buffer.push({
        symbol: event.trade.symbol,
        last: event.trade.price,
        updatedAt: event.trade.tradedAt,
      })
      buffer.pushTrade(event.trade)
    } else {
      return
    }

    // En pausa el parche ya está en el buffer, que es todo lo que hace falta:
    // acumularlo cuesta lo mismo que fundirlo con el del cuadro anterior, y
    // reanudar lo entrega de una sola vez.
    if (paused) return

    // La única diferencia entre el proyecto y la versión que escribiría
    // cualquiera. `immediate` vacía en el acto, así que cada mensaje provoca su
    // propio recorrido del árbol de React; `buffered` espera al cuadro.
    if (applyMode === 'immediate') flush()
    else scheduler.request()
  }

  /**
   * Pide la foto otra vez después de una caída.
   *
   * Es la mitad de la reconexión que casi nadie hace. Volver a conectar es
   * fácil; lo que cuesta es asumir que mientras no había conexión **el mercado
   * siguió moviéndose**, así que el stream reanudado solo trae lo que cambie a
   * partir de ahora y todo lo que se movió durante el hueco se quedaría con el
   * precio de antes de la caída, en pantalla y en verde.
   *
   * El almacén compara por hora del dato, así que la foto no puede pisar un
   * precio que ya haya llegado más nuevo por el stream.
   *
   * Kraken no necesita esto: al resuscribirse manda una foto él solo.
   */
  async function resync(source: FeedSourceConfig) {
    if (!source.fetchSnapshot) return
    try {
      const quotes = await source.fetchSnapshot()
      if (!stopped) applySnapshot(quotes)
    } catch {
      // Si la foto falla, el stream sigue trayendo precios: media tabla al día
      // es mejor que una tabla vacía. La insignia ya dice lo que hay.
    }
  }

  /**
   * Cuando una fuente se rinde, se prueba la siguiente.
   *
   * Solo hacia delante: cada salto mira las fuentes posteriores a la que falló,
   * así que la cadena termina siempre en vez de girar entre dos fuentes caídas.
   */
  async function failover(from: FeedSourceConfig) {
    const rest = sources.slice(sources.indexOf(from) + 1)
    if (rest.length === 0 || stopped) return
    from.transport.stop()
    for (const next of rest) {
      if (stopped) return
      try {
        await activate(next)
        return
      } catch {
        next.transport.stop()
      }
    }
  }

  function watch(source: FeedSourceConfig) {
    offState?.()
    let down = false
    offState = source.transport.onStateChange((state) => {
      if (state.phase === 'reconnecting') down = true
      if (state.phase === 'live' && down) {
        down = false
        void resync(source)
      }
      if (state.phase === 'offline') void failover(source)
    })
  }

  /**
   * Prueba las fuentes en orden y se queda con la primera que responda.
   *
   * Lo usan el arranque y el reintento manual. Que sea el mismo camino importa:
   * el botón de «reintentar» tiene que poder devolver a Binance a alguien que
   * acabó en Kraken por una caída pasajera, no dejarlo en el respaldo para
   * siempre.
   */
  async function startSources() {
    stopped = false
    exhausted = null

    for (const source of sources) {
      if (stopped) return
      try {
        await activate(source)
        return
      } catch {
        // Se intenta la siguiente. El motivo concreto no se enseña: desde el
        // navegador, «bloqueado por el país», «sin internet» y «Binance caído»
        // son indistinguibles, y adivinar cuál es sería mentir con confianza.
        source.transport.stop()
      }
    }

    // Ninguna respondió: se dice una sola vez y con todas las letras.
    if (stopped) return
    exhausted = {
      ...sources[0].transport.getState(),
      phase: 'offline',
      retryAt: null,
    }
    emitConnection()
  }

  async function activate(source: FeedSourceConfig) {
    offEvent?.()
    offEvent = source.transport.onEvent(onEvent)
    source.transport.start()
    source.transport.setSubscriptions({
      allTickers: true,
      trades: [],
      book: [],
      depth: [],
    })

    // Las dos cosas a la vez: que el socket llegue a vivo y que la foto llegue
    // entera. Que falle cualquiera de las dos descarta la fuente, porque una
    // tabla sin precios y un socket mudo se ven igual de rotos.
    const [quotes] = await Promise.all([
      source.fetchSnapshot?.(),
      waitForLive(source.transport),
    ])

    if (stopped) return

    // Cambiar de fuente deshace la pausa, y no es una excepción incómoda: cada
    // fuente cotiza contra otra moneda, así que al saltar a Kraken el filtro
    // pasa a USD y los pares congelados en pantalla dejan de existir en el
    // universo nuevo. Mantener la pausa dejaría la tabla vacía con el botón
    // diciendo «reanudar», que es pedirle a alguien que adivine qué pasó.
    setPaused(false)
    if (quotes) store.hydrate(quotes)

    // El filtro por defecto depende de la fuente: Binance cotiza contra USDT y
    // Kraken contra USD. Sin esto, caer al respaldo dejaría la tabla vacía con
    // la conexión en verde, que es la peor combinación posible.
    store.setFilter({ query: '', quoteAsset: source.quoteAsset })

    if (source.warmTrades) {
      // Los pares más líquidos primero: son los que de verdad mueven mensajes.
      const liquidos = store.getIndex().slice(0, warmStreams)
      source.transport.setSubscriptions({
        allTickers: true,
        trades: liquidos,
        // Lo alto del libro de esos mismos pares. Son dos streams por símbolo y
        // 400 en total, lejos del tope de 1.024 por conexión, y es lo que lleva
        // el caudal de unos 130 mensajes por segundo a cerca de mil: el número
        // que el proyecto presume, medido y no estimado.
        book: liquidos,
        depth: [],
      })
    }

    active = source
    exhausted = null
    watch(source)
    emitConnection()
  }

  return {
    store,
    applyMode,

    async start() {
      await startSources()
    },

    async retry() {
      // Se cierra todo antes de volver a empezar: una fuente a medio reintentar
      // dispararía su propio temporizador en mitad del arranque nuevo.
      offState?.()
      offState = null
      for (const source of sources) source.transport.stop()
      await startSources()
    },
    stop() {
      stopped = true
      scheduler.stop()
      offEvent?.()
      offEvent = null
      offState?.()
      offState = null
      for (const off of offRelay) off()
      for (const source of sources) source.transport.stop()
      active = null
    },

    setSubscriptions(next) {
      active?.transport.setSubscriptions(next)
    },

    pause() {
      setPaused(true)
    },

    resume() {
      setPaused(false)
    },

    isPaused() {
      return paused
    },

    onPauseChange(listener) {
      pauseListeners.add(listener)
      return () => {
        pauseListeners.delete(listener)
      }
    },

    getHistoryFetcher() {
      // La activa, no la primera: si Binance no respondió y manda Kraken, aquí
      // no hay historia que pedir y la ficha tiene que poder decirlo.
      return active?.fetchHistory ?? null
    },

    getConnectionState() {
      // Mientras no hay fuente activa, la que manda es **la primera**: es la que
      // se está intentando. Devolver la última decía «kraken» desde el primer
      // render incluso cuando Binance acababa respondiendo, y como la interfaz
      // se entera del cambio de fuente comparando este campo, el selector de
      // moneda se quedaba en USDT con la tabla llena de pares contra dólar.
      return currentState()
    },

    onConnectionChange(listener) {
      connectionListeners.add(listener)
      return () => {
        connectionListeners.delete(listener)
      }
    },
  }
}
