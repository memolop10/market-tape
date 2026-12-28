/**
 * La gráfica, reducida a aritmética.
 *
 * Está en `lib/` y no dentro del componente por el mismo motivo que
 * `virtual.ts`: así la parte que puede estar mal —escalas, extremos, series
 * raras— se prueba con números y sin montar React.
 *
 * Lo que devuelve es un `path` de SVG y los extremos. No hay librería de
 * gráficas, igual que no hay librería de virtualización: son veinte líneas de
 * regla de tres, y meter Recharts para dibujar sesenta puntos traería su propio
 * árbol de componentes al proyecto que presume de no renderizar de más.
 */

import type { PricePoint } from '@/market/types'

export type SparklineArgs = {
  points: readonly PricePoint[]
  width: number
  height: number
  /** Margen vertical, para que la línea no se pegue al borde del recuadro. */
  padding?: number
}

export type Sparkline = {
  /** El atributo `d` de un `<path>`. Vacío si no hay nada que dibujar. */
  path: string
  /** Dónde cae el último punto, para poder marcarlo con un círculo. */
  last: { x: number; y: number } | null
  min: number
  max: number
  /** Variación entre el primer punto y el último, en tanto por ciento. */
  changePercent: number
}

export type BuildSparkline = (args: SparklineArgs) => Sparkline

const EMPTY: Sparkline = {
  path: '',
  last: null,
  min: 0,
  max: 0,
  changePercent: 0,
}

/** Dos decimales bastan para un píxel y evitan un `d` de mil caracteres. */
function round(value: number): number {
  return Math.round(value * 100) / 100
}

export const buildSparkline: BuildSparkline = ({
  points,
  width,
  height,
  padding = 2,
}) => {
  if (points.length === 0) return EMPTY

  let min = points[0].price
  let max = points[0].price
  for (const point of points) {
    if (point.price < min) min = point.price
    if (point.price > max) max = point.price
  }

  const first = points[0].price
  const lastPrice = points[points.length - 1].price
  const changePercent = first === 0 ? 0 : ((lastPrice - first) / first) * 100

  const usable = Math.max(height - padding * 2, 0)
  const range = max - min

  // Un solo punto no tiene recorrido horizontal, y dividir entre cero daría
  // `NaN` en el `d`: el navegador no pinta nada y tampoco avisa.
  const step = points.length > 1 ? width / (points.length - 1) : 0

  // Con el precio quieto —una moneda estable, o un par dormido— el rango es
  // cero. Se dibuja por el centro: una línea plana es el dato, y repartir la
  // serie de arriba abajo inventaría un movimiento que no existe.
  const y = (price: number) =>
    range === 0
      ? round(height / 2)
      : // El SVG crece hacia abajo y los precios hacia arriba: por eso se resta.
        round(padding + usable - ((price - min) / range) * usable)

  let path = ''
  let lastPointX = 0
  let lastPointY = 0
  for (let i = 0; i < points.length; i++) {
    const x = round(i * step)
    const yy = y(points[i].price)
    path += i === 0 ? `M${x} ${yy}` : ` L${x} ${yy}`
    lastPointX = x
    lastPointY = yy
  }

  return {
    path,
    last: { x: lastPointX, y: lastPointY },
    min,
    max,
    changePercent,
  }
}
