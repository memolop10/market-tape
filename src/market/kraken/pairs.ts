/**
 * El catálogo de pares de Kraken.
 *
 * Existe porque Kraken no tiene un stream de «todo el mercado»: hay que saber a
 * qué suscribirse antes de suscribirse. Es la diferencia de forma más grande
 * entre las dos fuentes, y la razón de que el transporte de Kraken pida una
 * petición HTTP mientras el de Binance solo abre el socket.
 *
 * Son 671 KB de catálogo para quedarse con 622 nombres. Vale la pena igualmente:
 * la alternativa es una lista escrita a mano que envejece sola.
 */

import { z } from 'zod'
import { QUOTE_ASSET, REST_ASSET_PAIRS, toStreamSymbol } from '@/market/kraken/endpoints'

/**
 * Solo los tres campos que se usan, y todos opcionales porque el catálogo tiene
 * entradas antiguas a las que les falta `wsname`.
 */
const assetPairsSchema = z.object({
  error: z.array(z.string()),
  result: z.record(
    z.string(),
    z.object({
      wsname: z.string().optional(),
      status: z.string().optional(),
    }),
  ),
})

export type FetchKrakenSymbols = (options?: {
  signal?: AbortSignal
}) => Promise<readonly string[]>

/**
 * Los pares contra USD que están operando, con el nombre que entiende el socket.
 *
 * Se filtra por `status === 'online'` porque el catálogo incluye pares
 * retirados y en subasta: suscribirse a ellos devuelve un rechazo por cada uno y
 * ensucia la conexión sin aportar una fila.
 */
export const fetchKrakenSymbols: FetchKrakenSymbols = async (options) => {
  const response = await fetch(REST_ASSET_PAIRS, { signal: options?.signal })
  if (!response.ok) {
    throw new Error(
      `El catálogo de Kraken respondió ${response.status} ${response.statusText}.`,
    )
  }

  const parsed = assetPairsSchema.safeParse(await response.json())
  if (!parsed.success) {
    throw new Error('El catálogo de Kraken no tiene la forma esperada.')
  }
  if (parsed.data.error.length > 0) {
    throw new Error(`Kraken devolvió un error: ${parsed.data.error.join(', ')}`)
  }

  const symbols: string[] = []
  for (const pair of Object.values(parsed.data.result)) {
    if (pair.status !== 'online' || !pair.wsname) continue
    if (!pair.wsname.endsWith(`/${QUOTE_ASSET}`)) continue
    symbols.push(toStreamSymbol(pair.wsname))
  }
  return symbols
}
