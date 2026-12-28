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

/** Las velas de un símbolo: la historia que dibuja la ficha. */
export const REST_KLINES = 'https://api.binance.com/api/v3/klines'

/** La foto del libro, sin la cual el stream diferencial no significa nada. */
export const REST_DEPTH = 'https://api.binance.com/api/v3/depth'

/**
 * Qué historia se pide: una hora en velas de un minuto.
 *
 * Sesenta puntos son los que una gráfica de dos centímetros puede distinguir, y
 * la hora es el lapso en el que un par cripto de verdad se mueve. Pedir un día
 * en velas de un minuto serían 1.440 puntos para pintar sesenta píxeles.
 */
export const HISTORY_INTERVAL = '1m'
export const HISTORY_POINTS = 60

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
 * Lo alto del libro: mejor compra y mejor venta, cada vez que cambian.
 *
 * **Esta es la palanca del caudal**, y es la palanca medida: 200 símbolos dan
 * 944 mensajes por segundo, contra 379 de `@depth@100ms` sondeado en el mismo
 * minuto. Dos razones más para preferirla sobre la profundidad:
 *
 * - El mensaje **trae el símbolo**, así que funciona sobre `/ws` con
 *   `SUBSCRIBE`. Los streams parciales de profundidad (`@depth5@100ms`) no lo
 *   traen y obligarían a cambiar de endpoint, que es la trampa más cara del
 *   proyecto.
 * - Lo que entrega es **correcto por sí solo**. Mantener un libro local con el
 *   stream diferencial exige la foto REST y el control de secuencia; aquí no hay
 *   nada que reconstruir, y por tanto nada que inventar.
 *
 * Ojo con el nombre: el agregado de todo el mercado, `!bookTicker`, está
 * retirado y no entrega un solo paquete. El individual sí.
 */
export function bookTickerStream(symbol: SymbolId): string {
  return `${symbol.toLowerCase()}@bookTicker`
}

/**
 * Profundidad del libro cada 100 ms: unos 2 mensajes por segundo y símbolo.
 *
 * Es de la ficha de detalle de la fase 5, donde hay una escalera que pintar. Para
 * el caudal se usa `@bookTicker`, que mide más del doble y no necesita libro
 * local.
 */
export function depthStream(symbol: SymbolId): string {
  return `${symbol.toLowerCase()}@depth@100ms`
}

/**
 * La historia de un símbolo.
 *
 * Peso 2 por petición contra un tope de 6.000 por minuto, y se pide **al abrir
 * una fila**: no hay forma de que esto se acerque al límite. Verificado contra
 * la API en vivo —`x-mbx-used-weight` sube de 2 en 2—.
 */
export function klinesUrl(
  symbol: SymbolId,
  interval: string = HISTORY_INTERVAL,
  limit: number = HISTORY_POINTS,
): string {
  const params = new URLSearchParams({
    symbol: symbol.toUpperCase(),
    interval,
    limit: String(limit),
  })
  return `${REST_KLINES}?${params}`
}

/**
 * Cuántos escalones trae la foto del libro y cuántos se pintan.
 *
 * Veinte por lado: la escalera enseña doce y los ocho de más son el colchón
 * para que borrar escalones no la deje coja antes de que llegue el siguiente
 * mensaje. Con `limit` de 1 a 100 el peso es 5, verificado en la cabecera
 * `x-mbx-used-weight`.
 */
export const BOOK_LEVELS = 20

/**
 * La foto del libro de un símbolo.
 *
 * Es obligatoria, no un adorno: `@depth@100ms` manda **diferencias**, y sin la
 * foto con la que empalmarlas lo que se pinte es una escalera inventada.
 */
export function depthUrl(symbol: SymbolId, limit: number = BOOK_LEVELS): string {
  const params = new URLSearchParams({
    symbol: symbol.toUpperCase(),
    limit: String(limit),
  })
  return `${REST_DEPTH}?${params}`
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
