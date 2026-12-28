/**
 * El scroll y la ventana visible, del lado de React.
 *
 * `lib/virtual.ts` calcula; esto decide **cuándo** recalcular, que es la parte
 * donde se pierde el cuadro. El navegador dispara `scroll` muchas veces por
 * cuadro, y un `setState` por evento sería un render de la tabla por cada uno.
 * Aquí el `scrollTop` se guarda en una referencia y se convierte en render una
 * vez por cuadro con `requestAnimationFrame`: el mismo trato que reciben los
 * precios, por la misma razón.
 *
 * El contenedor se mide con `ResizeObserver` y no con `window.resize`: abrir la
 * ficha de detalle cambiará el alto de la tabla sin que la ventana se mueva.
 */

import { useCallback, useRef, useState } from 'react'
import { computeVisibleRange, type VisibleRange } from '@/lib/virtual'

export type UseVirtualWindowArgs = {
  rowCount: number
  rowHeight: number
  overscan: number
}

export type UseVirtualWindowResult = {
  range: VisibleRange
  /** Se pone en el contenedor con scroll. */
  containerRef: (node: HTMLElement | null) => void
  /** Deja una fila a la vista. Lo usa el teclado, que puede ir a una fila no pintada. */
  scrollToIndex: (index: number) => void
}

export function useVirtualWindow({
  rowCount,
  rowHeight,
  overscan,
}: UseVirtualWindowArgs): UseVirtualWindowResult {
  const [scrollTop, setScrollTop] = useState(0)
  const [viewportHeight, setViewportHeight] = useState(0)
  const node = useRef<HTMLElement | null>(null)
  const frame = useRef<number | null>(null)

  const containerRef = useCallback((element: HTMLElement | null) => {
    node.current = element
    if (!element) return

    const onScroll = () => {
      // Una petición de cuadro como mucho: cien eventos de scroll en el mismo
      // cuadro producen un render, no cien.
      if (frame.current !== null) return
      frame.current = requestAnimationFrame(() => {
        frame.current = null
        setScrollTop(element.scrollTop)
      })
    }

    element.addEventListener('scroll', onScroll, { passive: true })
    const observer = new ResizeObserver(([entry]) => {
      setViewportHeight(entry.contentRect.height)
    })
    observer.observe(element)
    setViewportHeight(element.clientHeight)

    // React 19 deja devolver la limpieza desde una referencia de función, así
    // que no hace falta un `useEffect` para desmontar lo que montó aquí.
    return () => {
      node.current = null
      element.removeEventListener('scroll', onScroll)
      observer.disconnect()
      if (frame.current !== null) cancelAnimationFrame(frame.current)
      frame.current = null
    }
  }, [])

  const scrollToIndex = useCallback(
    (index: number) => {
      const element = node.current
      if (!element) return

      const top = index * rowHeight
      const bottom = top + rowHeight
      // Solo se mueve si la fila no se ve entera: desplazar cuando ya está a la
      // vista haría saltar la tabla con cada flecha.
      if (top < element.scrollTop) element.scrollTop = top
      else if (bottom > element.scrollTop + element.clientHeight) {
        element.scrollTop = bottom - element.clientHeight
      }
    },
    [rowHeight],
  )

  const range = computeVisibleRange({
    scrollTop,
    viewportHeight,
    rowHeight,
    rowCount,
    overscan,
  })

  return { range, containerRef, scrollToIndex }
}
