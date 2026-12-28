/**
 * La ficha del instrumento, al abrir una fila.
 *
 * Hoy enseña dos cosas que no se contradicen: **la última hora**, traída por
 * REST al abrirla y quieta desde entonces, y **el precio vivo**, que es una
 * celda suscrita a su clave igual que las de la tabla. Esa separación es la
 * decisión del proyecto puesta en una pantalla pequeña: lo que cambia cientos
 * de veces por segundo se suscribe por clave, y lo que se pide una vez vive en
 * React.
 *
 * Lo que todavía no hace, y por eso sigue abierta la fase 5: pedir y soltar
 * `@trade` y `@depth@100ms` de su símbolo para la cinta de operaciones y la
 * escalera. Eso es lo que convertirá esta ficha en la prueba de que las
 * suscripciones se sueltan —abrir veinte filas no puede dejar veinte streams
 * colgando, porque el tope de Binance son 1.024 por conexión—.
 *
 * El panel se cierra con Escape y devuelve el foco a la fila que lo abrió.
 */

import { useEffect, useRef } from 'react'
import { QuoteCell } from '@/components/QuoteCell'
import { Sparkline } from '@/components/Sparkline'
import { usePriceHistory } from '@/hooks/usePriceHistory'
import type { SymbolId } from '@/market/types'

export type SymbolDetailProps = {
  symbol: SymbolId
  onClose: () => void
}

export function SymbolDetail({ symbol, onClose }: SymbolDetailProps) {
  const history = usePriceHistory(symbol)
  const panel = useRef<HTMLElement>(null)

  // Escape se escucha en el documento y no en el panel: quien abre una fila con
  // el teclado se queda con el foco en la tabla, así que un `onKeyDown` aquí
  // solo funcionaría si antes se le robara el foco a la fila.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <section
      ref={panel}
      aria-label={`Detalle de ${symbol}`}
      className="mb-3 rounded-lg border border-zinc-800 bg-zinc-900/40 p-4"
    >
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h2 className="text-base font-semibold tracking-tight">{symbol}</h2>
          {/* El precio vivo, suscrito a su clave: esta ficha no renderiza
              porque llegue un precio, renderiza esta celda. */}
          <span className="text-sm tabular-nums">
            <QuoteCell symbol={symbol} field="last" flash />
          </span>
          <span className="text-xs tabular-nums">
            <QuoteCell symbol={symbol} field="changePercent" />
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-zinc-700 px-2 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
        >
          Cerrar
        </button>
      </header>

      {history.status === 'loading' && (
        <p className="py-6 text-center text-xs text-zinc-500">
          Pidiendo la última hora…
        </p>
      )}

      {history.status === 'ready' && (
        <Sparkline points={history.points} label={`Precio de ${symbol}`} />
      )}

      {/* Las dos maneras de no tener gráfica se cuentan distinto, porque son
          cosas distintas: una es que el respaldo no sirve historia y la otra es
          que la petición falló. Juntarlas haría que un fallo pareciera una
          limitación del diseño. */}
      {history.status === 'unsupported' && (
        <p className="py-6 text-center text-xs text-zinc-500">
          La gráfica sale de Binance, y ahora mismo los precios vienen del
          respaldo de Kraken. El precio de arriba sí está en vivo.
        </p>
      )}

      {history.status === 'failed' && (
        <p className="py-6 text-center text-xs text-amber-300/80">
          No se pudo traer la última hora de {symbol}.
        </p>
      )}

      <p className="mt-2 text-xs text-zinc-600">
        Una hora en velas de un minuto, pedida al abrir la ficha. El precio de
        arriba sigue el stream; la línea no se redibuja con cada tick.
      </p>
    </section>
  )
}
