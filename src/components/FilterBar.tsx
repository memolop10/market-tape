/**
 * El filtro y el selector de moneda de cotización. Fase 2.
 *
 * El filtro vive en `useState` —lo mueve una persona— y se empuja al almacén,
 * que es quien reconstruye el índice. Eso tiene una consecuencia que hay que
 * respetar: `setFilter` reconstruye el índice **en el momento**, sin esperar al
 * próximo precio. Con el mercado quieto un sábado, escribir en el filtro tiene
 * que responder igual que con el mercado movido.
 *
 * Sin rebote. El rebote existe para no pegarle a un servidor; aquí filtrar es
 * recorrer un array en memoria, y meter 150 ms de espera entre la tecla y la
 * tabla empeora justo la métrica que el proyecto presume.
 */

import type { Filter } from '@/market/types'

export type FilterBarProps = {
  filter: Filter
  onFilterChange: (filter: Filter) => void
  /** Las monedas de cotización que existen en la foto: USDT, BTC, EUR… */
  quoteAssets: readonly string[]
  /** Cuántas filas pasan el filtro, para decirlo junto al campo. */
  visibleCount: number
}
