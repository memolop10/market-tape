/**
 * Recorrer la tabla con el teclado. Fase 2.
 *
 * Es un criterio del proyecto, no un extra: la tabla tiene que ser recorrible y
 * el foco visible. Y en una tabla virtualizada eso no sale gratis, porque la
 * fila a la que se quiere ir puede no existir en el DOM todavía.
 *
 * De ahí la forma: el `hook` guarda el índice enfocado —no el elemento—, pide a
 * la ventana visible que lo incluya, y solo entonces mueve el foco. Con
 * `tabindex` móvil: una sola fila es alcanzable con el tabulador, y dentro se
 * navega con las flechas. Si cada fila fuera tabulable, salir de la tabla
 * costaría cuatro mil pulsaciones.
 *
 * Arriba y abajo mueven una fila; `PageUp` y `PageDown`, una pantalla; `Home` y
 * `End`, a los extremos; `Enter` abre la ficha; `Escape` la cierra y devuelve el
 * foco a la fila.
 */

import type { KeyboardEvent } from 'react'
import type { SymbolId } from '@/market/types'

export type UseRowNavigationArgs = {
  index: readonly SymbolId[]
  /** Cuántas filas caben, para que `PageDown` salte una pantalla de verdad. */
  pageSize: number
  onOpen: (symbol: SymbolId) => void
}

export type UseRowNavigationResult = {
  focusedIndex: number
  /** Se pone en el elemento con `role="grid"`. */
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
}

export type UseRowNavigation = (
  args: UseRowNavigationArgs,
) => UseRowNavigationResult
