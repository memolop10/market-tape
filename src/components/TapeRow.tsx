/**
 * Una fila.
 *
 * Deliberadamente tonta: no se suscribe a ningún precio y no sabe cuál es el de
 * su símbolo. Sus props solo cambian cuando el índice cambia de orden, así que
 * con `memo` no renderiza aunque su símbolo esté cotizando cien veces por
 * segundo. Quien renderiza son sus celdas, cada una por su cuenta.
 *
 * Si alguna vez hace falta leer un precio aquí para decidir algo —un color de
 * fondo, un icono—, es señal de que ese algo pertenece a una celda.
 */

import { memo } from 'react'
import { QuoteCell } from '@/components/QuoteCell'
import { ROW_HEIGHT } from '@/config'
import type { SymbolId } from '@/market/types'

export type TapeRowProps = {
  symbol: SymbolId
  /** Posición dentro del índice: la lee el teclado y el `aria-rowindex`. */
  index: number
}

export const TapeRow = memo(function TapeRow({ symbol, index }: TapeRowProps) {
  return (
    <tr
      aria-rowindex={index + 2}
      className="border-b border-zinc-800/60 hover:bg-zinc-800/40"
      style={{ height: ROW_HEIGHT }}
    >
      <td className="px-3 font-medium text-zinc-300">{symbol}</td>
      <td className="px-3 text-right">
        <QuoteCell symbol={symbol} field="last" flash />
      </td>
      <td className="px-3 text-right">
        <QuoteCell symbol={symbol} field="changePercent" />
      </td>
      <td className="hidden px-3 text-right sm:table-cell">
        <QuoteCell symbol={symbol} field="high" />
      </td>
      <td className="hidden px-3 text-right sm:table-cell">
        <QuoteCell symbol={symbol} field="low" />
      </td>
      <td className="px-3 text-right text-zinc-400">
        <QuoteCell symbol={symbol} field="quoteVolume" />
      </td>
    </tr>
  )
})
