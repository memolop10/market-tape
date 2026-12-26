/**
 * La celda. El único componente suscrito al caudal. Fase 1.
 *
 * Aquí está la decisión que define el proyecto: `getSnapshot` devuelve **un
 * número**, no la cotización. `useSyncExternalStore` compara el valor anterior
 * con el nuevo por identidad, y los números se comparan por valor, así que
 * cuando llega un precio de BTCUSDT la celda del volumen de BTCUSDT se entera,
 * compara, ve que su número no cambió y **no renderiza**. Si la suscripción
 * fuera por fila, esa misma llegada renderizaría las cinco celdas.
 *
 * El parpadeo usa `previous`, que el almacén ya guarda. Lo apaga
 * `prefers-reduced-motion` desde CSS y no desde aquí: una consulta de medios en
 * JavaScript para algo que resuelve una regla de estilo es trabajo por cuadro a
 * cambio de nada. El color se queda cuando el movimiento se va, porque el color
 * es el dato.
 */

import type { SymbolId } from '@/market/types'

/**
 * Qué campo pinta la celda.
 *
 * `changePercent` no existe en `Quote`: es derivado. Se declara aquí como un
 * campo más para que la celda no tenga que saber cuáles se guardan y cuáles se
 * calculan.
 */
export type QuoteField =
  | 'last'
  | 'changePercent'
  | 'high'
  | 'low'
  | 'volume'
  | 'quoteVolume'

export type QuoteCellProps = {
  symbol: SymbolId
  field: QuoteField
  /** Parpadea al cambiar. Solo tiene sentido en el precio y en la variación. */
  flash?: boolean
}
