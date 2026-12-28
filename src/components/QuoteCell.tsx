/**
 * La celda. El único componente suscrito al caudal.
 *
 * Aquí está la decisión que define el proyecto: `getSnapshot` devuelve **un
 * número**, no la cotización. Cuando llega un precio de BTCUSDT, la celda del
 * volumen de BTCUSDT se entera, compara su número, ve que no cambió y **no
 * renderiza**. Con la suscripción en la fila, esa misma llegada renderizaría las
 * cinco celdas.
 *
 * El parpadeo se reinicia con `key`: un valor nuevo desmonta el `span` y la
 * animación de CSS vuelve a empezar. Alternativa descartada: un temporizador por
 * celda que quite una clase a los 400 ms, que serían treinta temporizadores
 * vivos con la tabla moviéndose. Lo apaga `prefers-reduced-motion` desde CSS y
 * no desde aquí: una consulta de medios en JavaScript para algo que resuelve una
 * regla de estilo es trabajo por cuadro a cambio de nada.
 */

import { usePriceDirection, useQuoteField } from '@/hooks/useQuoteField'
import {
  formatPercent,
  formatPrice,
  formatSpread,
  formatVolume,
} from '@/lib/format'
import { cn } from '@/lib/utils'
import type { SymbolId } from '@/market/types'

/**
 * Qué campo pinta la celda.
 *
 * `changePercent` y `spread` no existen en `Quote`: son derivados. Se declaran
 * aquí como un campo más para que la celda no tenga que saber cuáles se guardan
 * y cuáles se calculan.
 */
export type QuoteField =
  | 'last'
  | 'changePercent'
  | 'high'
  | 'low'
  | 'volume'
  | 'quoteVolume'
  /** También derivado, de `bid` y `ask`. Ver `spreadBps`. */
  | 'spread'

export type QuoteCellProps = {
  symbol: SymbolId
  field: QuoteField
  /** Parpadea al cambiar. Solo tiene sentido en el precio y en la variación. */
  flash?: boolean
}

function format(value: number, field: QuoteField): string {
  if (field === 'changePercent') return formatPercent(value)
  if (field === 'spread') return formatSpread(value)
  if (field === 'volume' || field === 'quoteVolume') return formatVolume(value)
  return formatPrice(value)
}

export function QuoteCell({ symbol, field, flash = false }: QuoteCellProps) {
  const value = useQuoteField(symbol, field)
  const direction = usePriceDirection(symbol)

  if (value === undefined) {
    // Todavía no hay cotización: un guion, no un cero. La interfaz no inventa.
    return <span className="text-zinc-600">—</span>
  }

  // El signo colorea la variación siempre; el precio solo mientras parpadea.
  const tone =
    field === 'changePercent'
      ? value > 0
        ? 'text-emerald-400'
        : value < 0
          ? 'text-rose-400'
          : 'text-zinc-400'
      : 'text-zinc-100'

  return (
    <span
      key={flash ? value : undefined}
      className={cn(
        'tabular-nums',
        tone,
        flash && direction === 'up' && 'flash-up',
        flash && direction === 'down' && 'flash-down',
      )}
    >
      {format(value, field)}
    </span>
  )
}
