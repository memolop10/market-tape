/**
 * El estado de la conexión.
 *
 * Sostiene uno de los criterios del proyecto: la interfaz nunca miente sobre la
 * frescura del dato. Por eso distingue seis cosas y no dos, porque
 * «conectado» y «llegando datos» no son lo mismo:
 *
 * - conectando, la primera vez;
 * - vivo, con mensajes recientes;
 * - **mudo**: el socket sigue abierto y hace más de tres segundos que no llega
 *   nada. `!miniTicker@arr` llega una vez por segundo incluso con el mercado
 *   quieto, así que ese silencio es una anomalía y lo que se ve es una foto
 *   vieja;
 * - **reconectando**, con la cuenta atrás del próximo intento. La cuenta no es
 *   decoración: sin ella, dieciséis segundos de espera creciente parecen un
 *   cuelgue;
 * - caído del todo, agotados los reintentos;
 * - **en pausa**, que es el único de los seis que provoca una persona. Un
 *   tablero congelado con el punto verde rompería el criterio más visible del
 *   proyecto, así que la pausa se dice aquí y no solo en el botón.
 *
 * El reloj de un segundo vive aquí y no en el padre: el silencio no genera
 * eventos, así que hace falta mirar la hora para detectarlo. Ponerlo arriba
 * haría que la tabla entera renderizara una vez por segundo; aquí solo
 * renderiza esta insignia.
 *
 * El cambio se anuncia con `aria-live`: enterarse de que los precios dejaron de
 * llegar no puede depender de ver un punto de color.
 */

import { useEffect, useState } from 'react'
import { useConnectionState } from '@/hooks/useConnectionState'
import { usePaused } from '@/hooks/usePaused'
import { STALE_AFTER_MS } from '@/config'
import { cn } from '@/lib/utils'
import type { ConnectionState } from '@/market/types'

export function ConnectionBadge() {
  const state = useConnectionState()
  const paused = usePaused()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000)
    return () => clearInterval(timer)
  }, [])

  const { label, dot, text } = describe(state, now, paused)

  return (
    <span
      aria-live="polite"
      className="inline-flex items-center gap-2 text-xs text-zinc-400"
    >
      <span className={cn('size-2 rounded-full', dot)} />
      <span className={text}>{label}</span>
    </span>
  )
}

/** Nombre de la fuente tal y como se enseña. */
function sourceName(source: ConnectionState['source']) {
  return source === 'kraken' ? 'Kraken' : 'Binance'
}

function describe(state: ConnectionState, now: number, paused: boolean) {
  const silentFor = state.lastMessageAt === null ? null : now - state.lastMessageAt

  if (state.phase === 'offline') {
    return {
      // «La última foto buena» solo si de verdad llegó alguna. Decirlo sin
      // haber recibido un mensaje prometería datos viejos donde no hay
      // ninguno, y nombrar una fuente cuando fallaron las dos daría a entender
      // que la otra ni se intentó.
      label:
        state.lastMessageAt === null
          ? 'Sin conexión con el mercado'
          : `Sin conexión con ${sourceName(state.source)} · lo que ves es la última foto buena`,
      dot: 'bg-rose-500',
      text: 'text-rose-300',
    }
  }

  if (state.phase === 'reconnecting') {
    // Se redondea hacia arriba para no enseñar «en 0 s» durante un segundo
    // entero antes de que pase algo.
    const seconds = Math.max(
      0,
      Math.ceil(((state.retryAt ?? now) - now) / 1_000),
    )
    return {
      label:
        seconds > 0
          ? `Reconectando · intento ${state.attempt} en ${seconds} s`
          : `Reconectando · intento ${state.attempt}`,
      dot: 'bg-amber-400 animate-pulse',
      text: 'text-amber-300',
    }
  }

  // Detrás de «sin conexión» y «reconectando» a propósito: esos dos cuentan algo
  // que la persona no decidió y que no sabe, mientras que la pausa la pulsó ella
  // y el botón de al lado ya dice «Reanudar». Delante de «en vivo», porque ahí la
  // pausa es justo lo que convertiría la insignia en mentira.
  if (paused) {
    return {
      label: 'En pausa · lo que ves está congelado',
      dot: 'bg-sky-400',
      text: 'text-sky-300',
    }
  }

  if (state.phase === 'connecting') {
    return { label: 'Conectando…', dot: 'bg-amber-400 animate-pulse', text: '' }
  }

  if (silentFor !== null && silentFor > STALE_AFTER_MS) {
    return {
      label: `Sin datos desde hace ${Math.round(silentFor / 1_000)} s`,
      dot: 'bg-amber-400',
      text: 'text-amber-300',
    }
  }

  return { label: 'En vivo', dot: 'bg-emerald-400', text: 'text-emerald-300' }
}
