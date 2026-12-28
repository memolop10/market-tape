/**
 * Una fila.
 *
 * Deliberadamente tonta: no se suscribe a ningún precio y no sabe cuál es el de
 * su símbolo. Sus props solo cambian cuando el índice cambia de orden o cuando
 * el foco se mueve, así que con `memo` no renderiza aunque su símbolo esté
 * cotizando cien veces por segundo. Quien renderiza son sus celdas, cada una por
 * su cuenta.
 *
 * Si alguna vez hace falta leer un precio aquí para decidir algo —un color de
 * fondo, un icono—, es señal de que ese algo pertenece a una celda.
 *
 * La prop `tick` es la única grieta, y está abierta a propósito: es lo que
 * convierte esta fila en la versión ingenua cuando se pide `?render=full`.
 */

import { memo } from 'react'
import { COLUMNS } from '@/components/columns'
import { QuoteCell } from '@/components/QuoteCell'
import { ROW_HEIGHT } from '@/config'
import { cn } from '@/lib/utils'
import type { SymbolId } from '@/market/types'

export type TapeRowProps = {
  symbol: SymbolId
  /** Posición dentro del índice completo, no dentro de lo pintado. */
  index: number
  focused: boolean
  onFocus: (index: number) => void
  /** Abre la ficha. Llega desde arriba para que `memo` pueda confiar en ella. */
  onSelect: (symbol: SymbolId) => void
  /** Si esta fila es la que tiene la ficha abierta. */
  selected: boolean
  /**
   * El contador de lotes del almacén. **Vale cero y no se mueve** en el modo
   * normal, que es lo que deja a `memo` hacer su trabajo.
   *
   * Con `?render=full` cambia con cada mensaje y rompe el `memo` a propósito:
   * esta fila y sus cinco celdas vuelven a ejecutarse, que es el coste exacto de
   * la versión que mete los precios en el estado de React.
   */
  tick: number
}

export const TapeRow = memo(function TapeRow({
  symbol,
  index,
  focused,
  onFocus,
  onSelect,
  selected,
}: TapeRowProps) {
  return (
    <div
      role="row"
      // Dentro de la tabla entera, no dentro de la ventana: es lo que permite a
      // un lector de pantalla decir «fila 2.481 de 3.162» con la fila 1 pintada
      // en el DOM y las 2.480 anteriores sin existir.
      aria-rowindex={index + 2}
      data-row-index={index}
      // `tabindex` móvil: solo la fila enfocada es alcanzable con el tabulador.
      tabIndex={focused ? 0 : -1}
      onFocus={() => onFocus(index)}
      onClick={() => onSelect(symbol)}
      // La fila abierta se marca para quien ve y para quien escucha: sin esto,
      // con la ficha de BTCUSDT abierta y la tabla reordenándose sola, no habría
      // forma de saber a qué fila corresponde lo que se está mirando.
      aria-selected={selected}
      className={cn(
        'tape-row cursor-pointer border-b border-zinc-800/60 hover:bg-zinc-800/40',
        focused && 'bg-zinc-800/40',
        selected && 'bg-zinc-800/70',
      )}
      style={{ height: ROW_HEIGHT }}
    >
      {COLUMNS.map((column) => (
        <div
          key={column.label}
          role="gridcell"
          className={cn(
            'px-3',
            column.align === 'right' && 'text-right',
            column.hideOnSmall && 'hidden sm:block',
          )}
        >
          {column.field ? (
            <QuoteCell symbol={symbol} field={column.field} flash={column.flash} />
          ) : (
            <span className="font-medium text-zinc-300">{symbol}</span>
          )}
        </div>
      ))}
    </div>
  )
})
