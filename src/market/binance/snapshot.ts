/**
 * La foto inicial y el resync, por REST.
 *
 * Pendiente de la fase 1. Aquí solo está fijada la frontera: lo que entra es
 * texto validado con Zod y lo que sale son `Quote` con números, para que nadie
 * más abajo tenga que convertir nada.
 */

import type { Quote, SymbolId } from '@/market/types'
import type { Ticker24h } from '@/market/binance/schema'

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
 * Convierte una fila del REST en cotización.
 *
 * `previous` arranca igual que `last`: al cargar no hay precio anterior, y
 * fingir uno pintaría de color una fila que no se ha movido.
 */
export type QuoteFromTicker = (ticker: Ticker24h) => Quote
