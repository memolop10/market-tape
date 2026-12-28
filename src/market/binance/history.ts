/**
 * La historia de un símbolo, por REST.
 *
 * La gráfica de la ficha no se construye acumulando el stream, y la decisión es
 * deliberada: el almacén guarda **el último** precio de cada símbolo, no una
 * serie, porque guardar una por los 3.167 símbolos sería memoria y trabajo por
 * mensaje para dibujar uno solo. Aquí se pide la última hora cuando alguien abre
 * una fila, de una vez, y se acabó.
 *
 * Eso además deja la gráfica **fuera del camino caliente**: lo que se dibuja no
 * cambia porque llegue un precio, así que ningún mensaje del stream puede
 * provocar que se recalculen sesenta puntos. El precio vivo de la ficha es una
 * celda suscrita a su clave, como las de la tabla.
 *
 * Es REST, así que se valida con Zod: misma frontera y mismo motivo que la foto.
 */

import { z } from 'zod'
import { klinesUrl } from '@/market/binance/endpoints'
import { historySchema, type Kline } from '@/market/binance/schema'
import type { PricePoint, SymbolId } from '@/market/types'

export type HistoryOptions = {
  /**
   * Para cancelar.
   *
   * No es cortesía: abrir cinco filas seguidas lanza cinco peticiones, y sin
   * cancelar gana la que conteste la última, que no tiene por qué ser la de la
   * fila abierta. La gráfica enseñaría otro símbolo con el título correcto.
   */
  signal?: AbortSignal
}

export type FetchHistory = (
  symbol: SymbolId,
  options?: HistoryOptions,
) => Promise<PricePoint[]>

/**
 * De la vela posicional al punto del dominio.
 *
 * Binance manda la vela como array, así que `0` es la hora de apertura y `4` el
 * cierre. Los índices están aquí y en ningún otro sitio.
 */
export function pointFromKline(kline: Kline): PricePoint {
  return { at: kline[0], price: Number(kline[4]) }
}

export const fetchHistory: FetchHistory = async (symbol, options) => {
  const response = await fetch(klinesUrl(symbol), { signal: options?.signal })

  if (!response.ok) {
    throw new Error(
      `La historia de ${symbol} respondió ${response.status} ${response.statusText}.`,
    )
  }

  const parsed = historySchema.safeParse(await response.json())
  if (!parsed.success) {
    // Mismo criterio que la foto: un formato que cambió se dice con todas las
    // letras y no se pinta a medias. Una gráfica con un hueco silencioso es
    // peor que una gráfica que falta.
    throw new Error(
      `La historia de ${symbol} no tiene la forma esperada: ${z.prettifyError(parsed.error)}`,
    )
  }

  // Un par recién listado puede traer menos de 60 velas, y un par retirado
  // puede traer ceros: un cero no es un precio bajo, es la ausencia de precio,
  // igual que en la foto.
  return parsed.data.map(pointFromKline).filter((point) => point.price > 0)
}
