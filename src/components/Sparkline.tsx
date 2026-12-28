/**
 * La gráfica de la última hora. Dibujo puro: no sabe de dónde salen los datos.
 *
 * Es el único componente del proyecto que pinta algo con forma, y sigue la misma
 * regla que todo lo demás: **no se suscribe al caudal**. Recibe los puntos que
 * la ficha pidió por REST y no vuelve a renderizar porque llegue un precio. El
 * precio vivo está al lado, en una celda suscrita a su clave, igual que en la
 * tabla.
 *
 * Accesible por obligación del proyecto, no por adorno: un `<svg>` sin texto
 * alternativo es un hueco para quien usa lector de pantalla. Lleva `role="img"`
 * y un resumen con lo que la línea dice —de cuánto a cuánto y cuánto se movió—,
 * que es exactamente lo que ve quien la mira.
 *
 * El `viewBox` hace el trabajo del responsive: el dibujo se calcula en un
 * sistema de coordenadas fijo y el navegador lo escala al ancho que haya.
 */

import { useMemo } from 'react'
import { buildSparkline } from '@/lib/sparkline'
import { formatPercent, formatPrice } from '@/lib/format'
import type { PricePoint } from '@/market/types'

export type SparklineProps = {
  points: readonly PricePoint[]
  /** Qué se está dibujando, para el texto alternativo. */
  label: string
}

const WIDTH = 600
const HEIGHT = 120

export function Sparkline({ points, label }: SparklineProps) {
  // Sesenta puntos no cuestan nada, pero esto se recalcularía en cada render
  // del padre; memoizarlo deja claro que el dibujo depende de los datos y de
  // nada más.
  const { path, last, min, max, changePercent } = useMemo(
    () => buildSparkline({ points, width: WIDTH, height: HEIGHT, padding: 6 }),
    [points],
  )

  if (path === '') {
    return (
      <p className="py-6 text-center text-xs text-zinc-500">
        No hay historia que enseñar de este par.
      </p>
    )
  }

  // El color lo decide el tramo entero, no el último tick: es lo que la línea
  // cuenta. Verde si acabó por encima de donde empezó.
  const tone = changePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'

  return (
    <figure className="m-0">
      <svg
        role="img"
        aria-label={`${label}: de ${formatPrice(min)} a ${formatPrice(max)} en la última hora, ${formatPercent(changePercent)}`}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        className={`h-28 w-full ${tone}`}
      >
        <path
          d={path}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          // El trazo no se estira con el `viewBox`: sin esto, al escalar a lo
          // ancho la línea saldría fina en horizontal y gorda en vertical.
          vectorEffect="non-scaling-stroke"
        />
        {last && <circle cx={last.x} cy={last.y} r={3} fill="currentColor" />}
      </svg>

      <figcaption className="mt-1 flex justify-between text-xs tabular-nums text-zinc-500">
        <span>Mínimo {formatPrice(min)}</span>
        <span className={tone}>{formatPercent(changePercent)} en la hora</span>
        <span>Máximo {formatPrice(max)}</span>
      </figcaption>
    </figure>
  )
}
