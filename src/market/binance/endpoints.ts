/**
 * Las direcciones de Binance y sus topes, verificados contra la API en vivo.
 *
 * No es un archivo de constantes de adorno: dos de los streams que la
 * documentación describe fueron retirados sin avisar, así que aquí solo entra
 * lo que se comprobó que entrega datos. `scripts/sondeo-binance.mjs` rehace esa
 * comprobación.
 */

import type { SymbolId } from '@/market/types'

/** La foto completa del mercado: 3.779 símbolos, 1,9 MB sin filtrar. */
export const REST_TICKER_24H = 'https://api.binance.com/api/v3/ticker/24hr'

/**
 * Endpoint de streams con suscripción dinámica.
 *
 * Es `/ws` y no `/stream?streams=`: las suscripciones cambian cuando la persona
 * abre una fila, y reconectar para cambiar la URL perdería el hueco que la
 * fase 3 se dedica a tapar.
 */
export const STREAM_URL = 'wss://stream.binance.com:9443/ws'

/**
 * El único agregado de todo el mercado que sigue vivo: un paquete por segundo
 * con los símbolos que se movieron, unos 54 de media.
 *
 * `!ticker@arr` y `!bookTicker` aceptan la suscripción y no entregan un solo
 * paquete —comprobado 30 s en tres hosts—. No volver a intentarlo.
 */
export const ALL_MINI_TICKERS = '!miniTicker@arr'

/** Cada operación individual. Sin límite de frecuencia: es el caudal de verdad. */
export function tradeStream(symbol: SymbolId): string {
  return `${symbol.toLowerCase()}@trade`
}

/**
 * Profundidad del libro cada 100 ms: ~4,9 mensajes por segundo y símbolo.
 *
 * Es la única palanca medida que lleva el caudal a mil mensajes por segundo, el
 * número que el proyecto presume. Por eso no es solo de la ficha de detalle.
 */
export function depthStream(symbol: SymbolId): string {
  return `${symbol.toLowerCase()}@depth@100ms`
}

/**
 * La foto, acotada a unos símbolos.
 *
 * El resync de la fase 3 pide solo lo visible: volver a traer 1,9 MB para tapar
 * un hueco de tres segundos cuesta más que el hueco.
 */
export function tickerUrl(symbols?: readonly SymbolId[]): string {
  if (!symbols || symbols.length === 0) return REST_TICKER_24H
  const list = JSON.stringify(symbols.map((s) => s.toUpperCase()))
  return `${REST_TICKER_24H}?symbols=${encodeURIComponent(list)}`
}

/**
 * Los topes que de verdad limitan el diseño, medidos y documentados.
 *
 * `inboundMessagesPerSecond` es el que sorprende: obliga a suscribirse en pocos
 * lotes grandes y no con un mensaje por símbolo, que es lo que saldría natural.
 */
export const LIMITS = {
  /** Streams simultáneos en una conexión. */
  streamsPerConnection: 1024,
  /** Mensajes que el cliente puede mandar por segundo antes de que lo echen. */
  inboundMessagesPerSecond: 5,
  /** Conexiones nuevas por IP cada cinco minutos. Afecta a la reconexión. */
  connectionsPer5Minutes: 300,
  /** Binance corta la conexión a las 24 h; hay que reconectar sin perder nada. */
  connectionLifetimeMs: 24 * 60 * 60 * 1000,
} as const
