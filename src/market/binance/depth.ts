/**
 * La foto del libro, por REST.
 *
 * Es la mitad obligatoria de la profundidad: `@depth@100ms` manda diferencias,
 * y una diferencia sin su punto de partida no es un libro, es una lista de
 * cambios. El `lastUpdateId` que trae esta foto es lo que permite saber qué
 * mensajes del stream ya están dentro y cuáles faltan por aplicar.
 *
 * Se valida con Zod por lo mismo que la foto del mercado y la historia: es REST,
 * llega una vez por ficha abierta, y aquí el coste no cuenta.
 */

import { z } from 'zod'
import { depthUrl } from '@/market/binance/endpoints'
import { bookSchema } from '@/market/binance/schema'
import type { BookSnapshot } from '@/market/book'
import type { BookLevel, SymbolId } from '@/market/types'

export type BookOptions = {
  /** Para abandonar la petición si se cierra la ficha o se abre otra fila. */
  signal?: AbortSignal
}

export type FetchBook = (
  symbol: SymbolId,
  options?: BookOptions,
) => Promise<BookSnapshot>

function levels(wire: readonly (readonly [string, string])[]): BookLevel[] {
  const parsed: BookLevel[] = new Array(wire.length)
  for (let i = 0; i < wire.length; i++) {
    parsed[i] = { price: Number(wire[i][0]), quantity: Number(wire[i][1]) }
  }
  return parsed
}

export const fetchBook: FetchBook = async (symbol, options) => {
  const response = await fetch(depthUrl(symbol), { signal: options?.signal })

  if (!response.ok) {
    throw new Error(
      `El libro de ${symbol} respondió ${response.status} ${response.statusText}.`,
    )
  }

  const parsed = bookSchema.safeParse(await response.json())
  if (!parsed.success) {
    throw new Error(
      `El libro de ${symbol} no tiene la forma esperada: ${z.prettifyError(parsed.error)}`,
    )
  }

  return {
    lastUpdateId: parsed.data.lastUpdateId,
    bids: levels(parsed.data.bids),
    asks: levels(parsed.data.asks),
  }
}
