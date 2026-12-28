/**
 * Recorrer la tabla con el teclado.
 *
 * Es un criterio del proyecto, no un extra. Y en una tabla virtualizada no sale
 * gratis, porque la fila a la que se quiere ir puede no existir en el DOM: de
 * ahí la forma de esto. El `hook` guarda el **índice** enfocado, no el elemento;
 * pide que la ventana lo incluya; y el componente mueve el foco cuando esa fila
 * ya está pintada.
 *
 * Con `tabindex` móvil: una sola fila es alcanzable con el tabulador y dentro se
 * navega con las flechas. Si cada fila fuera tabulable, salir de una tabla de
 * 3.162 filas costaría 3.162 pulsaciones.
 */

import { useCallback, useState, type KeyboardEvent } from 'react'

export type UseRowNavigationArgs = {
  rowCount: number
  /** Cuántas filas caben, para que `AvPág` salte una pantalla de verdad. */
  pageSize: number
  onScrollToIndex: (index: number) => void
}

export type UseRowNavigationResult = {
  focusedIndex: number
  setFocusedIndex: (index: number) => void
  /**
   * Sube cada vez que el teclado mueve el foco, y solo entonces.
   *
   * Quien pinta las filas lo usa para saber si debe mover el foco de verdad.
   * Hizo falta porque al saltar con `Fin` a la fila 740 de 741, la fila que
   * tenía el foco se desmonta al salir de la ventana, el foco cae al `body`, y
   * mirar dónde está el foco para decidir si moverlo deja de funcionar
   * justamente en el caso que hay que resolver.
   */
  focusRequest: number
  /** Se pone en el elemento con `role="grid"`. */
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
}

export function useRowNavigation({
  rowCount,
  pageSize,
  onScrollToIndex,
}: UseRowNavigationArgs): UseRowNavigationResult {
  const [focusedIndex, setFocusedIndex] = useState(0)
  const [focusRequest, setFocusRequest] = useState(0)

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (rowCount === 0) return

      const move = (to: number) => {
        const next = Math.min(Math.max(to, 0), rowCount - 1)
        // `preventDefault` solo cuando se navega de verdad: si no, se roba el
        // scroll de la página en una tabla que ya está arriba del todo.
        event.preventDefault()
        onScrollToIndex(next)
        setFocusedIndex(next)
        setFocusRequest((request) => request + 1)
      }

      switch (event.key) {
        case 'ArrowDown':
          return move(focusedIndex + 1)
        case 'ArrowUp':
          return move(focusedIndex - 1)
        case 'PageDown':
          return move(focusedIndex + pageSize)
        case 'PageUp':
          return move(focusedIndex - pageSize)
        case 'Home':
          return move(0)
        case 'End':
          return move(rowCount - 1)
        default:
          return
      }
    },
    [focusedIndex, onScrollToIndex, pageSize, rowCount],
  )

  return { focusedIndex, setFocusedIndex, focusRequest, onKeyDown }
}
