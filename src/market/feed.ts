/**
 * El cableado: foto REST, transporte, buffer y almacén en una sola pieza.
 * Pendiente de la fase 1.
 *
 * Existe para que ningún componente tenga que saber en qué orden se arranca
 * todo esto. Y para que el modo de fuerza bruta de la fase 4 sea un cambio de
 * una línea aquí —saltarse el buffer y aplicar cada mensaje al llegar— en vez de
 * una rama por todo el código.
 */

import type { QuoteStore } from '@/market/store'
import type { Subscriptions, Transport, Unsubscribe } from '@/market/transport'
import type { FetchSnapshot } from '@/market/binance/snapshot'
import type { ConnectionState } from '@/market/types'

export type Feed = {
  /** El almacén que la interfaz consume. Lo crea el feed, no al revés. */
  readonly store: QuoteStore
  /** Pide la foto y abre el stream. */
  start(): Promise<void>
  stop(): void
  /** Qué se escucha ahora mismo; lo mueve la fila abierta. */
  setSubscriptions(next: Subscriptions): void
  /** Estado de la conexión. Cambia pocas veces, así que React lo lee con `useState`. */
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
   * Cuántos pares líquidos se suscriben a `@trade` y `@depth` al arrancar.
   *
   * Es la perilla del caudal: con 200 símbolos en profundidad son mil mensajes
   * por segundo medidos. El tope de Binance son 1.024 streams por conexión.
   */
  warmStreams?: number
}

export type CreateFeed = (options: FeedOptions) => Feed
