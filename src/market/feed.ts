/**
 * El cableado: foto REST, transporte, buffer y almacén en una sola pieza.
 *
 * Existe para que ningún componente tenga que saber en qué orden se arranca
 * todo esto. Y para que el modo de fuerza bruta de la fase 4 sea un cambio de
 * una línea aquí —saltarse el buffer y aplicar cada mensaje al llegar— en vez de
 * una rama por todo el código. Esa línea es `applyMode`, y está abajo.
 */

import { WARM_STREAMS } from '@/config'
import { createFlushScheduler, createUpdateBuffer } from '@/market/buffer'
import { createQuoteStore, type QuoteStore } from '@/market/store'
import type { FetchSnapshot } from '@/market/binance/snapshot'
import type { Subscriptions, Transport, Unsubscribe } from '@/market/transport'
import type { ConnectionState } from '@/market/types'

export type Feed = {
  /** El almacén que la interfaz consume. Lo crea el feed, no al revés. */
  readonly store: QuoteStore
  /** Pide la foto y abre el stream. */
  start(): Promise<void>
  stop(): void
  /** Qué se escucha ahora mismo; lo mueve la fila abierta. */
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

export type FeedOptions = {
  transport: Transport
  fetchSnapshot: FetchSnapshot
  applyMode?: ApplyMode
  /**
   * Cuántos pares líquidos se suscriben a `@trade` al arrancar.
   *
   * Es la perilla del caudal. El tope de Binance son 1.024 streams por conexión.
   */
  warmStreams?: number
  store?: QuoteStore
}

export type CreateFeed = (options: FeedOptions) => Feed

export const createFeed: CreateFeed = ({
  transport,
  fetchSnapshot,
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

  const onEvent = (event: Parameters<Parameters<Transport['onEvent']>[0]>[0]) => {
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

  return {
    store,

    async start() {
      stopped = false
      // La suscripción a los eventos se ata en `start` y se suelta en `stop`, no
      // al crear el feed. Si se atara una sola vez, en desarrollo el montaje
      // doble de `StrictMode` la soltaría en el primer desmontaje y el segundo
      // arranque no recibiría un solo precio: socket abierto, pantalla muerta.
      offEvent?.()
      offEvent = transport.onEvent(onEvent)

      // El stream se abre antes de pedir la foto: la petición tarda cerca de un
      // segundo con 1,9 MB, y lo que llegue mientras tanto se queda esperando en
      // el buffer en vez de perderse. La foto no lo pisa, porque el almacén
      // compara por hora del dato y no por orden de llegada.
      transport.start()
      transport.setSubscriptions({
        allTickers: true,
        trades: [],
        depth: [],
      })

      const quotes = await fetchSnapshot()
      // Si alguien cerró mientras llegaba la foto —en desarrollo pasa en cada
      // montaje doble de `StrictMode`—, no se siembra un almacén que ya no se
      // usa.
      if (stopped) return
      store.hydrate(quotes)

      // Los pares más líquidos primero: son los que de verdad mueven mensajes.
      // `@trade` no tiene límite de frecuencia, al revés que el agregado.
      const liquidos = store.getIndex().slice(0, warmStreams)
      transport.setSubscriptions({
        allTickers: true,
        trades: liquidos,
        depth: [],
      })
    },

    stop() {
      stopped = true
      scheduler.stop()
      offEvent?.()
      offEvent = null
      transport.stop()
    },

    setSubscriptions(next) {
      transport.setSubscriptions(next)
    },

    getConnectionState() {
      return transport.getState()
    },

    onConnectionChange(listener) {
      return transport.onStateChange(listener)
    },
  }
}
