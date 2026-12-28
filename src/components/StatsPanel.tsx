/**
 * Las cifras: mensajes por segundo, vaciados y tiempo por cuadro.
 *
 * Es lo que convierte «optimización de rendimiento» en un número que alguien
 * puede mirar. Y es, a la vez, el componente con más posibilidades de arruinar
 * lo que mide: un panel suscrito al caudal renderizaría sesenta veces por
 * segundo y se convertiría en parte del coste. Por eso el almacén le avisa como
 * mucho una vez por segundo.
 *
 * El peor cuadro se enseña además de la mediana porque la media esconde
 * exactamente los tirones que se quieren ver.
 */

import { useStoreStats } from '@/hooks/useStoreStats'
import { FRAME_BUDGET_MS } from '@/config'
import { cn } from '@/lib/utils'

export function StatsPanel() {
  const stats = useStoreStats()

  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-zinc-500 sm:grid-cols-4">
      <Stat label="Mensajes/s" value={String(stats.messagesPerSecond)} />
      <Stat label="Vaciados/s" value={String(stats.flushesPerSecond)} />
      <Stat
        label="Cuadro, mediana"
        value={`${stats.medianFlushMs.toFixed(2)} ms`}
      />
      <Stat
        label="Cuadro, peor"
        value={`${stats.worstFlushMs.toFixed(2)} ms`}
        warn={stats.worstFlushMs > FRAME_BUDGET_MS}
      />
    </dl>
  )
}

function Stat({
  label,
  value,
  warn = false,
}: {
  label: string
  value: string
  warn?: boolean
}) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt>{label}</dt>
      <dd className={cn('tabular-nums', warn ? 'text-amber-300' : 'text-zinc-300')}>
        {value}
      </dd>
    </div>
  )
}
