/**
 * La cinta: las últimas operaciones del símbolo abierto.
 *
 * Es el único sitio donde el caudal se enseña como secuencia y no como estado,
 * así que es el único que no puede coalescer: en la tabla, dos precios en el
 * mismo cuadro son uno —el último—, pero aquí son dos líneas. Por eso el buffer
 * encola las operaciones en vez de pisarlas, y por eso la lista está acotada a
 * `TRADE_HISTORY`: sin tope, media hora con BTCUSDT abierto son cientos de miles
 * de nodos.
 *
 * Sin animación de entrada. A quince operaciones por segundo, animar la llegada
 * convierte una lectura en un parpadeo continuo.
 *
 * Se pinta al revés que como se guarda —la más reciente arriba— y eso se hace
 * con CSS (`flex-direction: column-reverse`) y no invirtiendo el array.
 *
 * La clave es el identificador de la operación, y no una compuesta con hora,
 * precio y cantidad: ETHUSDT cruza operaciones idénticas en el mismo
 * milisegundo, y con claves repetidas React deja de reconciliar la lista y
 * acumula nodos. Medido antes de arreglarlo: 1.003 `<li>` vivos para cincuenta
 * operaciones, creciendo sin parar.
 */

import { useTrades } from '@/hooks/useTrades'
import { formatPrice } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { SymbolId } from '@/market/types'

export type TradeTapeProps = {
  symbol: SymbolId
}

/** Cuántas operaciones se pintan. Las mismas que escalones tiene la escalera. */
const TAPE_ROWS = 12

const hora = new Intl.DateTimeFormat('es-MX', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

export function TradeTape({ symbol }: TradeTapeProps) {
  const trades = useTrades(symbol)

  if (trades.length === 0) {
    return (
      <p className="py-4 text-center text-xs text-zinc-500">
        Esperando operaciones de {symbol}…
      </p>
    )
  }

  return (
    // `flex-col-reverse` pone la más reciente arriba sin invertir el array. Y
    // solo las últimas doce, las que caben: el almacén guarda cincuenta para
    // que la cinta no se vacíe al reabrir, pero pintar las cincuenta dejaba una
    // fila cortada por la mitad, que se lee como un fallo de pintado.
    <ul className="flex flex-col-reverse text-xs tabular-nums">
      {trades.slice(-TAPE_ROWS).map((trade) => (
        <li
          key={trade.id}
          className="flex justify-between gap-3 border-b border-zinc-800/40 px-1 py-0.5"
        >
          {/* El color es la agresión, no la dirección del precio: rojo cuando
              quien compró estaba en el libro, es decir, cuando la operación la
              forzó una venta. */}
          <span className={cn(trade.buyerIsMaker ? 'text-rose-400' : 'text-emerald-400')}>
            {formatPrice(trade.price)}
          </span>
          <span className="text-zinc-400">{trade.quantity}</span>
          <span className="text-zinc-600">{hora.format(trade.tradedAt)}</span>
        </li>
      ))}
    </ul>
  )
}
