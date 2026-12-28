/**
 * El parseo de Kraken. Mismo papel que el de Binance y mucho menos trabajo,
 * porque aquí los números ya vienen como números.
 *
 * Lo que sí hay que traducir es el vocabulario, y hay dos cuentas que conviene
 * dejar escritas porque son aproximaciones y no conversiones:
 *
 * - **La apertura.** Kraken no la manda; manda la variación en valor absoluto.
 *   `open = last - change` la recupera exactamente.
 * - **El volumen en dólares.** Kraken da el volumen en moneda base y el precio
 *   medio ponderado. `volume × vwap` es el volumen en dólares con el error del
 *   redondeo del vwap, que para ordenar una columna es irrelevante. Binance lo
 *   manda ya calculado; esta es la diferencia honesta entre las dos fuentes.
 */

import { toDomainSymbol } from '@/market/kraken/endpoints'
import type {
  WireKrakenMessage,
  WireKrakenTicker,
} from '@/market/kraken/wire'
import type { Quote, QuotePatch, StreamEvent } from '@/market/types'

function updatedAt(ticker: WireKrakenTicker): number {
  // La hora del servidor cuando la hay; la local cuando no. Kraken la manda en
  // la foto y a veces la omite en las actualizaciones.
  const parsed = ticker.timestamp ? Date.parse(ticker.timestamp) : Number.NaN
  return Number.isFinite(parsed) ? parsed : Date.now()
}

export function quoteFromKraken(ticker: WireKrakenTicker): Quote {
  return {
    symbol: toDomainSymbol(ticker.symbol),
    last: ticker.last,
    open: ticker.last - ticker.change,
    high: ticker.high,
    low: ticker.low,
    volume: ticker.volume,
    quoteVolume: ticker.volume * ticker.vwap,
    // Kraken manda el libro en el mismo ticker, así que el respaldo enseña el
    // spread sin pedir nada aparte. Es lo único donde sale ganando a Binance.
    bid: ticker.bid,
    ask: ticker.ask,
    previous: ticker.last,
    updatedAt: updatedAt(ticker),
  }
}

export function patchFromKraken(ticker: WireKrakenTicker): QuotePatch {
  return {
    symbol: toDomainSymbol(ticker.symbol),
    last: ticker.last,
    open: ticker.last - ticker.change,
    high: ticker.high,
    low: ticker.low,
    volume: ticker.volume,
    quoteVolume: ticker.volume * ticker.vwap,
    bid: ticker.bid,
    ask: ticker.ask,
    updatedAt: updatedAt(ticker),
  }
}

/**
 * De texto del socket a evento del dominio.
 *
 * La foto y las actualizaciones llegan por el mismo canal y con el mismo objeto
 * dentro; lo único que las distingue es el campo `type`. Confundirlas tendría un
 * efecto silencioso y feo: tratar la foto como parches dejaría el almacén vacío,
 * porque un parche de un símbolo desconocido se tira.
 */
export function parseKrakenMessage(data: string): StreamEvent | null {
  let message: unknown
  try {
    message = JSON.parse(data)
  } catch {
    return null
  }

  if (typeof message !== 'object' || message === null) return null
  const wire = message as WireKrakenMessage

  if (!('channel' in wire) || wire.channel !== 'ticker') return null
  const ticker = wire as { type: string; data?: readonly WireKrakenTicker[] }
  if (!Array.isArray(ticker.data)) return null

  if (ticker.type === 'snapshot') {
    return { type: 'snapshot', quotes: ticker.data.map(quoteFromKraken) }
  }

  return { type: 'quotes', patches: ticker.data.map(patchFromKraken) }
}
