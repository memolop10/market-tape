/**
 * La ficha del instrumento, al abrir una fila.
 *
 * Enseña tres cosas que llegan por tres caminos distintos, y esa es justo la
 * decisión del proyecto puesta en una pantalla pequeña:
 *
 * - **La última hora**, pedida por REST al abrir y quieta desde entonces.
 * - **El precio vivo**, una celda suscrita a su clave como las de la tabla.
 * - **La cinta y la escalera**, que son caudal de verdad: operaciones una a una
 *   —lo único que no coalesce— y el libro local reconstruido con la foto REST
 *   más las diferencias de `@depth@100ms`.
 *
 * Lo que de verdad hace, además de enseñar datos: **pide y suelta
 * suscripciones**. Al abrirse añade `@trade` y `@depth@100ms` de su símbolo; al
 * cerrarse las quita. Si no las quitara, abrir veinte filas a lo largo de una
 * sesión dejaría veinte streams colgando y el tope de Binance son 1.024 por
 * conexión: el fallo aparecería media hora después, lejos de su causa.
 *
 * Quien las pide es el feed, no este componente: aquí solo se dice qué símbolo
 * está abierto. Un componente que mandara el juego de suscripciones completo
 * podría apagar sin querer el caudal de la tabla.
 *
 * El panel se cierra con Escape.
 */

import { useEffect } from 'react'
import { DepthLadder } from '@/components/DepthLadder'
import { QuoteCell } from '@/components/QuoteCell'
import { Sparkline } from '@/components/Sparkline'
import { TradeTape } from '@/components/TradeTape'
import { useMarketFeed } from '@/hooks/useMarketStore'
import { useOrderBook } from '@/hooks/useOrderBook'
import { usePriceHistory } from '@/hooks/usePriceHistory'
import type { SymbolId } from '@/market/types'

export type SymbolDetailProps = {
  symbol: SymbolId
  onClose: () => void
}

export function SymbolDetail({ symbol, onClose }: SymbolDetailProps) {
  const feed = useMarketFeed()
  const history = usePriceHistory(symbol)
  const book = useOrderBook()

  // Pedir y soltar. La limpieza no es higiene opcional: es la mitad que
  // demuestra que el ciclo existe, y la que falla en silencio si falta.
  useEffect(() => {
    feed.setDetailSymbol(symbol)
    return () => feed.setDetailSymbol(null)
  }, [feed, symbol])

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
          La gráfica, la cinta y el libro salen de Binance, y ahora mismo los
          precios vienen del respaldo de Kraken. El precio de arriba sí está en
          vivo.
        </p>
      )}

      {history.status === 'failed' && (
        <p className="py-6 text-center text-xs text-amber-300/80">
          No se pudo traer la última hora de {symbol}.
        </p>
      )}

      {history.status !== 'unsupported' && (
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          <div>
            <h3 className="mb-2 text-xs font-medium tracking-wide text-zinc-400 uppercase">
              Operaciones
            </h3>
            <TradeTape symbol={symbol} />
          </div>

          <div>
            <h3 className="mb-2 text-xs font-medium tracking-wide text-zinc-400 uppercase">
              Libro
            </h3>
            {book && book.symbol === symbol ? (
              <DepthLadder book={book} />
            ) : (
              <p className="py-4 text-center text-xs text-zinc-500">
                Reconstruyendo el libro de {symbol}…
              </p>
            )}
          </div>
        </div>
      )}

      <p className="mt-3 text-xs text-zinc-600">
        Una hora en velas de un minuto, pedida al abrir la ficha; la línea no se
        redibuja con cada tick. Las operaciones y el libro sí llegan por el
        stream, y sus suscripciones se sueltan al cerrar.
      </p>
    </section>
  )
}
