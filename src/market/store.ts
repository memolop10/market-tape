/**
 * El almacén externo. Es el proyecto. Pendiente de la fase 1.
 *
 * Tres reglas que no se negocian, porque son las que hacen que esto funcione:
 *
 * 1. **Suscripción por clave.** Cuando llega el precio de BTCUSDT se notifica a
 *    quien escucha BTCUSDT y a nadie más. Un almacén con un solo listener
 *    global sería Redux otra vez y la tabla entera renderizaría por cada
 *    precio.
 * 2. **`getQuote` devuelve la misma referencia hasta que esa cotización cambia
 *    de verdad.** `useSyncExternalStore` compara por identidad en cada render:
 *    si se devolviera un objeto nuevo, React avisaría de un bucle infinito y
 *    tendría razón.
 * 3. **Nada aquí importa React.** El almacén se prueba sin montar un
 *    componente, que es justo por lo que se escribe a mano.
 */

import type { BufferedUpdates } from '@/market/buffer'
import type { Filter, Quote, Sort, SymbolId, Trade } from '@/market/types'
import type { Unsubscribe } from '@/market/transport'

export type QuoteStore = {
  /**
   * Siembra el almacén con la foto REST.
   *
   * También la usa el resync de la fase 3, así que tiene que poder llegar con
   * el stream ya corriendo y no pisar un precio más nuevo con uno más viejo:
   * manda `updatedAt`, no el orden de llegada.
   */
  hydrate(quotes: readonly Quote[]): void

  /**
   * Aplica un cuadro entero de cambios. La llama el vaciado del buffer y nadie
   * más: es el único punto de entrada del caudal.
   *
   * Dentro de esta misma llamada se recalcula el índice ordenado, antes de
   * notificar. Si se recalculara después, la tabla pintaría un cuadro con el
   * orden viejo y los precios nuevos.
   */
  applyUpdates(updates: BufferedUpdates): void

  getQuote(symbol: SymbolId): Quote | undefined
  subscribeQuote(symbol: SymbolId, listener: () => void): Unsubscribe

  /**
   * Los símbolos visibles, ya filtrados y ordenados.
   *
   * Es una clave más del almacén: la tabla se suscribe a «el orden cambió» igual
   * que una celda se suscribe a su precio. Por eso ordenar por variación de 24 h
   * no devuelve la tormenta de renders por la puerta de atrás.
   */
  getIndex(): readonly SymbolId[]
  subscribeIndex(listener: () => void): Unsubscribe

  /** Las últimas operaciones del símbolo, más reciente primero. */
  getTrades(symbol: SymbolId): readonly Trade[]
  subscribeTrades(symbol: SymbolId, listener: () => void): Unsubscribe

  /**
   * Filtro y orden.
   *
   * Los escribe React —son estado de interfaz— pero se leen dentro del vaciado,
   * así que viven aquí. Cambiarlos reconstruye el índice de inmediato y no
   * espera al próximo precio: con el mercado quieto, escribir en el filtro tiene
   * que responder igual.
   */
  getSort(): Sort
  setSort(sort: Sort): void
  getFilter(): Filter
  setFilter(filter: Filter): void

  /**
   * Las cifras de la fase 4. Notifica **una vez por segundo**, no por cuadro:
   * un panel suscrito a esto no puede ser la causa de sesenta renders.
   */
  getStats(): StoreStats
  subscribeStats(listener: () => void): Unsubscribe
}

/** Lo que hay que poder enseñar para que «rendimiento» deje de ser una palabra. */
export type StoreStats = {
  /** Mensajes que entraron en el último segundo. */
  messagesPerSecond: number
  /** Vaciados en el último segundo: el techo es la frecuencia de la pantalla. */
  flushesPerSecond: number
  /** Cuánto tardó el último vaciado, con el reordenado incluido. */
  lastFlushMs: number
  /** El peor vaciado del último segundo: la media esconde justo los tirones. */
  worstFlushMs: number
  /** Símbolos en el almacén y símbolos que pasan el filtro. */
  symbolCount: number
  visibleCount: number
}

export type CreateQuoteStore = (initial?: {
  sort?: Sort
  filter?: Filter
}) => QuoteStore
