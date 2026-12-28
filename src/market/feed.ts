/**
 * El cableado: fuentes, foto, transporte, buffer y almacén en una sola pieza.
 *
 * Aquí vive la decisión que hace que el enlace funcione desde cualquier país.
 * Binance está bloqueado en varios —EE. UU. entre ellos— y la conexión sale del
 * navegador de quien abre la página, así que el proyecto no puede *saber* si su
 * fuente principal va a responder: tiene que intentarlo y, si no, pasar a la
 * siguiente. Eso es todo lo que hace `start()`.
 *
 * Y aquí vive también el interruptor de `?render=full`: `applyMode`.
 */

import { WARM_STREAMS } from '@/config'
import { createFlushScheduler, createUpdateBuffer } from '@/market/buffer'
import { createQuoteStore, type QuoteStore } from '@/market/store'
import type { FetchSnapshot } from '@/market/binance/snapshot'
import type { Subscriptions, Transport, Unsubscribe } from '@/market/transport'
import type { ConnectionState, StreamEvent } from '@/market/types'

export type Feed = {
  readonly store: QuoteStore
  start(): Promise<void>
  stop(): void
  setSubscriptions(next: Subscriptions): void
  getConnectionState(): ConnectionState
  onConnectionChange(listener: (state: ConnectionState) => void): Unsubscribe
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
  let active: FeedSourceConfig | null = null

  const onEvent = (event: StreamEvent) => {
    // La foto no pasa por el buffer: se siembra. Un parche de un símbolo que el
    // almacén no conoce se tira, así que si la foto se fundiera con los precios
    // la tabla se quedaría vacía para siempre.
    if (event.type === 'snapshot') {
      store.hydrate(event.quotes)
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

    // La única diferencia entre el proyecto y la versión que escribiría
    // cualquiera. `immediate` vacía en el acto, así que cada mensaje provoca su
    // propio recorrido del árbol de React; `buffered` espera al cuadro.
    if (applyMode === 'immediate') flush()
    else scheduler.request()
  }

  async function activate(source: FeedSourceConfig) {
    offEvent?.()
    offEvent = source.transport.onEvent(onEvent)
    source.transport.start()
    source.transport.setSubscriptions({ allTickers: true, trades: [], depth: [] })

    // Las dos cosas a la vez: que el socket llegue a vivo y que la foto llegue
    // entera. Que falle cualquiera de las dos descarta la fuente, porque una
    // tabla sin precios y un socket mudo se ven igual de rotos.
    const [quotes] = await Promise.all([
      source.fetchSnapshot?.(),
      waitForLive(source.transport),
    ])

    if (stopped) return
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
        depth: [],
      })
    }

    active = source
  }

  return {
    store,

    async start() {
      stopped = false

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

      // Ninguna respondió. El estado que quede es el de la última intentada, que
      // ya dice `offline`: la interfaz lo cuenta y no se inventa una tabla.
    },

    stop() {
      stopped = true
      scheduler.stop()
      offEvent?.()
      offEvent = null
      for (const source of sources) source.transport.stop()
      active = null
    },

    setSubscriptions(next) {
      active?.transport.setSubscriptions(next)
    },

    getConnectionState() {
      // Mientras no hay fuente activa, la que manda es **la primera**: es la que
      // se está intentando. Devolver la última decía «kraken» desde el primer
      // render incluso cuando Binance acababa respondiendo, y como la interfaz
      // se entera del cambio de fuente comparando este campo, el selector de
      // moneda se quedaba en USDT con la tabla llena de pares contra dólar.
      return (active ?? sources[0]).transport.getState()
    },

    onConnectionChange(listener) {
      // Se escuchan todas las fuentes, no solo la activa: durante el intento de
      // la primera, la interfaz tiene que poder decir «conectando» y luego
      // «sin conexión» sin que nadie vuelva a suscribirse.
      const offs = sources.map((source) => source.transport.onStateChange(listener))
      return () => {
        for (const off of offs) off()
      }
    },
  }
}
