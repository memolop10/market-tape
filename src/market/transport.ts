/**
 * La frontera entre «de dónde vienen los precios» y «qué se hace con ellos».
 *
 * Existe por la fase 3: Binance está bloqueado en algunos países y la conexión
 * sale del navegador de quien abre el enlace, así que el respaldo de Kraken
 * tiene que poder entrar sin tocar el buffer ni el almacén. Si esta interfaz no
 * existiera, el nombre de Binance acabaría dentro del almacén.
 */

import type { ConnectionState, StreamEvent, SymbolId } from '@/market/types'

export type Unsubscribe = () => void

/**
 * Qué se quiere escuchar, declarado como estado y no como órdenes.
 *
 * El transporte compara lo que hay con lo que se pide y manda solo la
 * diferencia, en pocos lotes: Binance echa al cliente que pasa de cinco
 * mensajes por segundo, y un `subscribe()` por fila abierta llegaría a eso.
 */
export type Subscriptions = {
  /** El agregado de todo el mercado, que alimenta la tabla. */
  allTickers: boolean
  /** Pares con la cinta de operaciones abierta. */
  trades: readonly SymbolId[]
  /**
   * Pares con lo alto del libro.
   *
   * Es la palanca del caudal: 200 de estos son 944 mensajes por segundo
   * medidos, más del doble que la misma cantidad de profundidad.
   */
  book: readonly SymbolId[]
  /** Pares con profundidad: la escalera del detalle, en la fase 5. */
  depth: readonly SymbolId[]
}

export type Transport = {
  readonly source: ConnectionState['source']
  /** Abre la conexión. Idempotente: llamarla dos veces no abre dos sockets. */
  start(): void
  /** Cierra sin reintentar. Lo usa el desmontaje, no la reconexión. */
  stop(): void
  /** Declara el estado deseado; el transporte calcula el delta. */
  setSubscriptions(next: Subscriptions): void
  /** Los eventos ya parseados. El transporte no sabe qué se hace con ellos. */
  onEvent(listener: (event: StreamEvent) => void): Unsubscribe
  /** Fase, intentos y hora del último mensaje: lo que la insignia necesita. */
  onStateChange(listener: (state: ConnectionState) => void): Unsubscribe
  getState(): ConnectionState
}
