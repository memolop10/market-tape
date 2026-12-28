/**
 * El estado de la conexión.
 *
 * Sostiene uno de los criterios del proyecto: la interfaz nunca miente sobre la
 * frescura del dato. Por eso distingue cuatro cosas y no dos, porque
 * «conectado» y «llegando datos» no son lo mismo:
 *
 * - conectando, la primera vez;
 * - vivo, con mensajes recientes;
 * - **mudo**: el socket sigue abierto y hace más de tres segundos que no llega
 *   nada. `!miniTicker@arr` llega una vez por segundo incluso con el mercado
 *   quieto, así que ese silencio es una anomalía y lo que se ve es una foto
 *   vieja;
 * - caído.
 *
 * El reloj de un segundo vive aquí y no en el padre, a diferencia de lo que
 * decía el contrato: el silencio no genera eventos, así que hace falta mirar la
 * hora para detectarlo. Ponerlo arriba haría que la tabla entera renderizara una
 * vez por segundo; aquí solo renderiza esta insignia.
 *
 * El cambio se anuncia con `aria-live`: enterarse de que los precios dejaron de
 * llegar no puede depender de ver un punto de color.
 */

import { useEffect, useState } from 'react'
import { useConnectionState } from '@/hooks/useConnectionState'
import { STALE_AFTER_MS } from '@/market/binance/socket'
import { cn } from '@/lib/utils'

export function ConnectionBadge() {
  const state = useConnectionState()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000)
    return () => clearInterval(timer)
  }, [])

  const silentFor = state.lastMessageAt === null ? null : now - state.lastMessageAt
  const stale =
    state.phase === 'live' && silentFor !== null && silentFor > STALE_AFTER_MS

  const { label, dot, text } = describe(state.phase, stale, silentFor)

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

function describe(
  phase: ReturnType<typeof useConnectionState>['phase'],
  stale: boolean,
  silentFor: number | null,
) {
  if (phase === 'offline') {
    return {
      label: 'Sin conexión · lo que ves es la última foto buena',
      dot: 'bg-rose-500',
      text: 'text-rose-300',
    }
  }
  if (phase === 'connecting') {
    return { label: 'Conectando…', dot: 'bg-amber-400 animate-pulse', text: '' }
  }
  if (phase === 'reconnecting') {
    return { label: 'Reconectando…', dot: 'bg-amber-400 animate-pulse', text: '' }
  }
  if (stale) {
    const seconds = Math.round((silentFor ?? 0) / 1_000)
    return {
      label: `Sin datos desde hace ${seconds} s`,
      dot: 'bg-amber-400',
      text: 'text-amber-300',
    }
  }
  return { label: 'En vivo', dot: 'bg-emerald-400', text: 'text-emerald-300' }
}
