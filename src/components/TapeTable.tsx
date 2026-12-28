/**
 * La tabla.
 *
 * De momento, treinta filas: la virtualización es la fase 2 y el índice ya trae
 * los más de tres mil símbolos detrás, así que recortar aquí es una línea y no
 * una simplificación que luego haya que deshacer.
 *
 * Se suscribe **solo al índice**, nunca a un precio. Con el mercado a pleno
 * caudal y nadie tocando nada, este componente no renderiza: renderizan las
 * celdas visibles.
 */

import { TapeRow } from '@/components/TapeRow'
import { useVisibleIndex } from '@/hooks/useVisibleIndex'

export type TapeTableProps = {
  /** Cuántas filas se pintan mientras no haya virtualización. */
  rows?: number
}

export function TapeTable({ rows = 30 }: TapeTableProps) {
  const index = useVisibleIndex()
  const visible = index.slice(0, rows)

  if (visible.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-zinc-500">
        Pidiendo la foto del mercado…
      </p>
    )
  }

  return (
    <table className="w-full border-collapse text-sm" aria-rowcount={index.length}>
      <thead className="sticky top-0 bg-zinc-950 text-xs uppercase tracking-wide text-zinc-500">
        <tr className="border-b border-zinc-800">
          <th className="px-3 py-2 text-left font-medium">Par</th>
          <th className="px-3 py-2 text-right font-medium">Último</th>
          <th className="px-3 py-2 text-right font-medium">24 h</th>
          <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">
            Máximo
          </th>
          <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">
            Mínimo
          </th>
          <th className="px-3 py-2 text-right font-medium">Volumen</th>
        </tr>
      </thead>
      <tbody>
        {visible.map((symbol, position) => (
          <TapeRow key={symbol} symbol={symbol} index={position} />
        ))}
      </tbody>
    </table>
  )
}
