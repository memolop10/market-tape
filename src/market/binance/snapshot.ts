/**
 * La foto inicial y el resync, por REST.
 *
 * Es la frontera: lo que entra es texto validado con Zod y lo que sale son
 * `Quote` con números, para que nadie más abajo tenga que convertir nada.
 */

import { z } from 'zod'
import { tickerUrl } from '@/market/binance/endpoints'
import { snapshotSchema, type Ticker24h } from '@/market/binance/schema'
import type { Quote, SymbolId } from '@/market/types'

export type SnapshotOptions = {
  /**
   * Acota la petición. Sin esto son 1,9 MB; el resync de la fase 3 pasa solo
   * los símbolos visibles.
   */
  symbols?: readonly SymbolId[]
  /** Para cancelar si la persona recarga o si el stream vuelve antes. */
  signal?: AbortSignal
}

/**
 * Trae la foto, la valida y la convierte.
 *
 * Que devuelva `Quote[]` y no el crudo de Binance es deliberado: si el almacén
 * recibiera la forma del REST, tendría que conocer las dos formas y la frontera
 * se desdibujaría a la primera prisa.
 */
export type FetchSnapshot = (options?: SnapshotOptions) => Promise<Quote[]>

/**
 * Convierte una fila del REST en cotización, o en nada.
 *
 * Devuelve `null` para los símbolos que no tienen precio: de los 3.779 que trae
 * la foto, **612 vienen con todo a cero** —pares retirados como BCCBTC, con
 * `count` en 0 y un `closeTime` de hace días—. Un cero no es un precio bajo, es
 * la ausencia de precio, y pintarlo en la tabla sería justo el dato inventado
 * que el proyecto promete no tener.
 *
 * El efecto secundario hay que tenerlo presente en la fase 1: el almacén recibirá
 * parches del stream de símbolos que no están en la foto, y tiene que
 * ignorarlos sin romperse hasta el siguiente resync.
 */
export type QuoteFromTicker = (ticker: Ticker24h) => Quote | null

export const quoteFromTicker: QuoteFromTicker = (ticker) => {
  const last = Number(ticker.lastPrice)
  if (!Number.isFinite(last) || last === 0) return null

  return {
    symbol: ticker.symbol,
    last,
    open: Number(ticker.openPrice),
    high: Number(ticker.highPrice),
    low: Number(ticker.lowPrice),
    volume: Number(ticker.volume),
    quoteVolume: Number(ticker.quoteVolume),
    // El libro de la foto, para que el spread no sea un guion hasta que llegue
    // el primer `@bookTicker`. De los 741 pares solo 200 se suscriben al libro:
    // el resto se queda con este, que es viejo pero es real.
    bid: Number(ticker.bidPrice),
    ask: Number(ticker.askPrice),
    // Al cargar no hay precio anterior. Igualarlo al último deja la fila sin
    // color, que es lo honesto: todavía no se ha movido delante de nadie.
    previous: last,
    // `closeTime` es el cierre de la ventana móvil de 24 h, o sea ahora mismo en
    // un símbolo vivo. Es lo más parecido a «cuándo vale esto» que trae el REST.
    updatedAt: ticker.closeTime,
  }
}

export const fetchSnapshot: FetchSnapshot = async (options) => {
  const response = await fetch(tickerUrl(options?.symbols), {
    signal: options?.signal,
  })

  if (!response.ok) {
    throw new Error(
      `La foto de Binance respondió ${response.status} ${response.statusText}. ` +
        'Puede estar bloqueada en este país: toca el respaldo de Kraken.',
    )
  }

  const parsed = snapshotSchema.safeParse(await response.json())
  if (!parsed.success) {
    // El mensaje legible importa: este es el único punto del proyecto donde un
    // cambio de formato de Binance puede verse como un error y no como una
    // tabla de `NaN`. Malgastarlo en un `ZodError` crudo sería tirar la ventaja.
    throw new Error(
      `La foto de Binance no tiene la forma esperada. ${z.prettifyError(parsed.error)}`,
    )
  }

  // Un bucle y no `map().filter()`: son casi cuatro mil elementos y esto corre
  // también en cada reconexión, así que no hay motivo para crear el array
  // intermedio.
  const quotes: Quote[] = []
  for (const ticker of parsed.data) {
    const quote = quoteFromTicker(ticker)
    if (quote) quotes.push(quote)
  }
  return quotes
}
