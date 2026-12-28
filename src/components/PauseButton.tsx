/**
 * El botón de pausa.
 *
 * Existe por una razón práctica: con el mercado movido, leer una fila concreta
 * es perseguir un número que cambia bajo el cursor. Y por una de demostración:
 * es lo que permite enseñar el antes y el después sin recargar —se pausa, se
 * mira el panel de cifras, se reanuda y se ve el caudal entero entrar de golpe—.
 *
 * Lo único que hace es llamar al feed. Pausar no es dejar de pintar, es dejar de
 * vaciar el buffer, y esa decisión no es de un componente: si viviera aquí, los
 * precios seguirían llegando al almacén y cada celda seguiría despertándose para
 * decidir no pintarse.
 *
 * `aria-pressed` y no dos botones distintos: es un interruptor con dos
 * posiciones, y quien navega con lector de pantalla tiene que poder saber en
 * cuál está sin deducirlo de la etiqueta.
 */

import { usePaused } from '@/hooks/usePaused'
import { useMarketFeed } from '@/hooks/useMarketStore'
import { cn } from '@/lib/utils'

export function PauseButton() {
  const feed = useMarketFeed()
  const paused = usePaused()

  return (
    <button
      type="button"
      aria-pressed={paused}
      onClick={() => (paused ? feed.resume() : feed.pause())}
      className={cn(
        'rounded-md border px-3 py-1 text-xs transition-colors',
        paused
          ? 'border-sky-700 bg-sky-950/60 text-sky-200 hover:bg-sky-900/60'
          : 'border-zinc-700 text-zinc-300 hover:bg-zinc-800',
      )}
    >
      {paused ? 'Reanudar' : 'Pausa'}
    </button>
  )
}
