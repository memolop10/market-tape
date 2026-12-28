/**
 * La tabla larga.
 *
 * Se suscribe **solo al índice**, nunca a un precio. Con el mercado a pleno
 * caudal y nadie tocando nada, este componente no renderiza: renderizan las
 * celdas visibles, que son unas veinte de las 3.162 filas que dice tener.
 *
 * La excepción es `?render=full`, y es a propósito: ahí sí se suscribe a «algo
 * cambió» y renderiza con cada mensaje, porque el antes que el proyecto presume
 * tiene que ser ejecutable y no una descripción.
 *
 * El montaje es el clásico y cabe en tres cajas: un contenedor con scroll, un
 * espaciador que mide lo que mediría la tabla entera —para que la barra no
 * mienta— y un bloque con las filas pintadas empujado con `translateY`.
 */

import { useCallback, useEffect, useRef } from 'react'
import { TapeHeader } from '@/components/TapeHeader'
import { TapeRow } from '@/components/TapeRow'
import { OVERSCAN_ROWS, ROW_HEIGHT } from '@/config'
import { useRowNavigation } from '@/hooks/useRowNavigation'
import { useBruteForce, useStoreVersion } from '@/hooks/useBruteForce'
import { useVirtualWindow } from '@/hooks/useVirtualWindow'
import { useVisibleIndex } from '@/hooks/useVisibleIndex'
import type { Sort, SymbolId } from '@/market/types'

export type TapeTableProps = {
  sort: Sort
  onSortChange: (sort: Sort) => void
  /** Abrir la ficha de un símbolo, con el ratón o con el teclado. */
  onSelect: (symbol: SymbolId) => void
  /** El símbolo con la ficha abierta, si hay alguno. */
  selected: SymbolId | null
}

export function TapeTable({
  sort,
  onSortChange,
  onSelect,
  selected,
}: TapeTableProps) {
  const index = useVisibleIndex()

  // Cero en el modo normal, y entonces esta tabla no renderiza porque llegue un
  // precio. Con `?render=full` sube con cada lote, baja como prop a las filas y
  // les rompe el `memo`: un render del árbol por mensaje, que es la versión
  // ingenua y la mitad que hay que poder enseñar.
  const tick = useStoreVersion()
  const bruteForce = useBruteForce()
  const { range, containerRef, scrollToIndex } = useVirtualWindow({
    rowCount: index.length,
    rowHeight: ROW_HEIGHT,
    overscan: OVERSCAN_ROWS,
  })

  // Abrir por teclado necesita el símbolo que hay en esa posición, y la
  // posición la sabe el teclado y no la fila: la fila ni siquiera existe en el
  // DOM si está fuera de la ventana visible.
  const activate = useCallback(
    (position: number) => {
      const symbol = index[position]
      if (symbol) onSelect(symbol)
    },
    [index, onSelect],
  )

  const { focusedIndex, setFocusedIndex, focusRequest, onKeyDown } = useRowNavigation({
    onActivate: activate,
    rowCount: index.length,
    // Una pantalla de filas, no un número redondo inventado.
    pageSize: Math.max(1, Math.floor(range.totalHeight === 0 ? 1 : (range.end - range.start) / 2)),
    onScrollToIndex: scrollToIndex,
  })

  // El foco se mueve después de pintar, porque la fila a la que se va puede no
  // haber existido en el DOM cuando se pulsó la tecla. Es toda la dificultad de
  // teclear sobre una tabla virtualizada, y se nota con `Fin`: la fila 740 de
  // 741 no está pintada, y la que tenía el foco desaparece al salir la ventana.
  //
  // Por eso se consume la petición solo cuando la fila existe: si todavía no se
  // ha pintado, el efecto vuelve a intentarlo en cuanto la ventana se mueva. Y
  // por eso la petición la cuenta el teclado: así el foco nunca se roba al
  // cargar ni al desplazarse con el ratón.
  const served = useRef(0)
  useEffect(() => {
    if (focusRequest === served.current) return
    const row = document.querySelector<HTMLElement>(`[data-row-index="${focusedIndex}"]`)
    if (!row) return
    served.current = focusRequest
    row.focus()
  }, [focusRequest, focusedIndex, range.start, range.end])

  // La otra mitad del antes: la versión ingenua tampoco virtualiza, así que en
  // `?render=full` se pintan las 741 filas y no las 29 que caben. Las dos
  // decisiones se desactivan juntas porque juntas se tapan: con la ventana
  // puesta, renderizar 29 filas por mensaje no le cuesta nada a una máquina de
  // hoy, y el antes saldría tan bueno como el después.
  const visible = bruteForce ? index : index.slice(range.start, range.end)
  const first = bruteForce ? 0 : range.start

  return (
    <div
      role="grid"
      aria-label="Precios del mercado"
      aria-rowcount={index.length}
      className="text-sm"
      onKeyDown={onKeyDown}
    >
      <div role="rowgroup" className="sticky top-0 z-10">
        <TapeHeader sort={sort} onSortChange={onSortChange} />
      </div>

      <div
        ref={containerRef}
        className="h-[clamp(18rem,60vh,42rem)] overflow-y-auto overflow-x-hidden"
      >
        {/* El espaciador mide la tabla entera: 3.162 filas de 28 px son 88.536
            px de barra de scroll, aunque en el DOM haya veinte. */}
        <div style={{ height: range.totalHeight }}>
          <div
            role="rowgroup"
            style={{ transform: `translateY(${bruteForce ? 0 : range.offsetY}px)` }}
          >
            {visible.map((symbol, position) => {
              const absolute = first + position
              return (
                <TapeRow
                  key={symbol}
                  symbol={symbol}
                  index={absolute}
                  focused={absolute === focusedIndex}
                  onFocus={setFocusedIndex}
                  onSelect={onSelect}
                  selected={symbol === selected}
                  tick={tick}
                />
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
