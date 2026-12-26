/**
 * El scroll y la ventana visible, del lado de React. Fase 2.
 *
 * `lib/virtual.ts` calcula; esto decide cuándo recalcular, que es la parte donde
 * se pierde el cuadro. El navegador dispara `scroll` muchas veces por cuadro, y
 * un `setState` por evento sería un render de la tabla por cada uno. Aquí el
 * `scrollTop` se guarda en una referencia y se convierte en render una vez por
 * cuadro con `requestAnimationFrame`: el mismo trato que reciben los precios,
 * por la misma razón.
 *
 * El contenedor se mide con `ResizeObserver` y no con `window.resize`: cambiar
 * de pestaña del detalle cambia el alto de la tabla sin que la ventana se mueva.
 */

import type { VisibleRange } from '@/lib/virtual'

export type UseVirtualWindowArgs = {
  rowCount: number
  rowHeight: number
  overscan: number
}

export type UseVirtualWindowResult = {
  range: VisibleRange
  /** Se pone en el contenedor con scroll. */
  containerRef: (node: HTMLElement | null) => void
}

export type UseVirtualWindow = (
  args: UseVirtualWindowArgs,
) => UseVirtualWindowResult
