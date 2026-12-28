import { describe, expect, it } from 'vitest'
import { buildSparkline } from '@/lib/sparkline'
import type { PricePoint } from '@/market/types'

function serie(...precios: number[]): PricePoint[] {
  return precios.map((price, i) => ({ at: 1_000 + i * 60_000, price }))
}

describe('buildSparkline', () => {
  it('reparte los puntos a lo ancho y escala el precio al alto', () => {
    const { path } = buildSparkline({
      points: serie(10, 20, 30),
      width: 100,
      height: 100,
      padding: 0,
    })

    // El mínimo abajo (y = 100), el máximo arriba (y = 0) y el de en medio en
    // medio: el SVG crece hacia abajo y el precio hacia arriba.
    expect(path).toBe('M0 100 L50 50 L100 0')
  })

  it('deja el último punto donde termina la línea, para poder marcarlo', () => {
    const { last } = buildSparkline({
      points: serie(10, 30),
      width: 80,
      height: 40,
      padding: 0,
    })

    expect(last).toEqual({ x: 80, y: 0 })
  })

  it('da los extremos y la variación del tramo', () => {
    const grafica = buildSparkline({
      points: serie(100, 90, 110),
      width: 60,
      height: 20,
    })

    expect(grafica.min).toBe(90)
    expect(grafica.max).toBe(110)
    expect(grafica.changePercent).toBeCloseTo(10, 6)
  })

  // Una moneda estable o un par dormido: el rango es cero y la división daría
  // `NaN`. El navegador no pinta un `d` con `NaN` y tampoco avisa de nada.
  it('dibuja plano cuando el precio no se movió, sin NaN', () => {
    const { path, changePercent } = buildSparkline({
      points: serie(5, 5, 5),
      width: 100,
      height: 40,
    })

    expect(path).toBe('M0 20 L50 20 L100 20')
    expect(path).not.toContain('NaN')
    expect(changePercent).toBe(0)
  })

  // Un par recién listado puede traer una sola vela: sin recorrido horizontal
  // no hay línea que trazar, pero tampoco puede salir un `d` roto.
  it('aguanta un solo punto', () => {
    const { path, last } = buildSparkline({ points: serie(7), width: 100, height: 40 })

    expect(path).toBe('M0 20')
    expect(last).toEqual({ x: 0, y: 20 })
  })

  it('devuelve una gráfica vacía sin puntos, en vez de lanzar', () => {
    expect(buildSparkline({ points: [], width: 100, height: 40 })).toEqual({
      path: '',
      last: null,
      min: 0,
      max: 0,
      changePercent: 0,
    })
  })

  // El margen existe para que la línea no se corte contra el borde del
  // recuadro, así que tiene que respetarse arriba y abajo.
  it('respeta el margen vertical', () => {
    const { path } = buildSparkline({
      points: serie(10, 20),
      width: 10,
      height: 100,
      padding: 10,
    })

    expect(path).toBe('M0 90 L10 10')
  })
})
