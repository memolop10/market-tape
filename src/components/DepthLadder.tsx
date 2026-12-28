/**
 * La escalera: los mejores escalones del libro, con su barra de acumulado.
 *
 * Lo que enseña no es un stream: es un **libro local** reconstruido aquí, con la
 * foto REST y las diferencias de `@depth@100ms` encajadas por número de
 * secuencia. Esa es la parte que casi nadie hace bien y por eso vive aparte, en
 * `market/book.ts`, probada con números.
 *
 * La barra mide el **acumulado** y no la cantidad del escalón: lo que importa
 * para leer un libro no es cuánto hay en un precio suelto, sino cuánto hay que
 * comerse para llegar hasta él. Se calcula aquí, sobre doce filas, porque es
 * dibujo y no dominio.
 *
 * Sin la columna de acumulado en números: con el libro moviéndose diez veces por
 * segundo, tres columnas de cifras cambiando a la vez no se leen. La barra sí.
 */

import { formatPrice } from '@/lib/format'
import type { BookLevel, OrderBook } from '@/market/types'

export type DepthLadderProps = {
  book: OrderBook
  /** Cuántos escalones por lado se pintan. El libro guarda más de colchón. */
  levels?: number
}

type Row = {
  level: BookLevel
  /** Cuánto hay acumulado hasta este escalón, incluido. */
  total: number
}

function rows(levels: readonly BookLevel[], count: number): Row[] {
  const result: Row[] = []
  let total = 0
  for (const level of levels.slice(0, count)) {
    total += level.quantity
    result.push({ level, total })
  }
  return result
}

function maxTotal(rows: Row[]): number {
  return rows.length === 0 ? 0 : rows[rows.length - 1].total
}

export function DepthLadder({ book, levels = 12 }: DepthLadderProps) {
  const bids = rows(book.bids, levels)
  const asks = rows(book.asks, levels)

  // La misma escala en los dos lados: con escalas distintas, un lado flaco
  // parecería tan profundo como uno gordo y la escalera mentiría justo en lo
  // que se mira.
  const scale = Math.max(maxTotal(bids), maxTotal(asks), 1)

  const spread =
    book.bids.length > 0 && book.asks.length > 0
      ? book.asks[0].price - book.bids[0].price
      : null

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
        <Side rows={bids} scale={scale} side="compra" />
        <Side rows={asks} scale={scale} side="venta" />
      </div>

      {spread !== null && (
        <p className="mt-2 text-center text-xs text-zinc-500">
          Diferencia entre la mejor compra y la mejor venta:{' '}
          <span className="tabular-nums text-zinc-300">{formatPrice(spread)}</span>
        </p>
      )}
    </div>
  )
}

function Side({
  rows,
  scale,
  side,
}: {
  rows: Row[]
  scale: number
  side: 'compra' | 'venta'
}) {
  const compra = side === 'compra'

  return (
    <ul aria-label={`Mejores órdenes de ${side}`} className="space-y-px">
      {rows.map(({ level, total }) => (
        <li key={level.price} className="relative px-1 py-0.5">
          {/* La barra va detrás del número y se mide en porcentaje del
              acumulado mayor, así que no hace falta saber el ancho en píxeles:
              esto se escala solo cuando la ficha cambia de tamaño. */}
          <span
            aria-hidden
            className={`absolute inset-y-0 ${compra ? 'right-0' : 'left-0'} ${
              compra ? 'bg-emerald-500/15' : 'bg-rose-500/15'
            }`}
            style={{ width: `${(total / scale) * 100}%` }}
          />
          <span className="relative flex justify-between gap-2">
            <span className={compra ? 'text-emerald-400' : 'text-rose-400'}>
              {formatPrice(level.price)}
            </span>
            <span className="text-zinc-400">{level.quantity}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
