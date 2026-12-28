import { describe, expect, it } from 'vitest'
import { computeVisibleRange } from '@/lib/virtual'

/** 3.162 filas de 28 px en un hueco de 560 px: veinte filas enteras caben. */
const base = {
  scrollTop: 0,
  viewportHeight: 560,
  rowHeight: 28,
  rowCount: 3_162,
  overscan: 3,
}

describe('computeVisibleRange', () => {
  it('pinta las filas que caben más el margen, no las 3.162', () => {
    const range = computeVisibleRange(base)

    // 20 que caben + 1 partida + 3 de margen por abajo. Arriba no hay margen
    // porque no hay nada por encima de la primera.
    expect(range.start).toBe(0)
    expect(range.end).toBe(24)
    expect(range.offsetY).toBe(0)
  })

  // La barra de scroll tiene que medir lo que mediría la tabla entera, o la
  // persona no sabe cuánto hay debajo.
  it('declara el alto total aunque no pinte nada', () => {
    expect(computeVisibleRange(base).totalHeight).toBe(3_162 * 28)
    expect(computeVisibleRange({ ...base, viewportHeight: 0 }).totalHeight).toBe(
      3_162 * 28,
    )
  })

  it('desplaza el bloque al bajar', () => {
    const range = computeVisibleRange({ ...base, scrollTop: 2_800 })

    // 2.800 / 28 = fila 100; menos 3 de margen.
    expect(range.start).toBe(97)
    expect(range.end).toBe(124)
    // El desplazamiento es el de la primera fila pintada, no el del scroll.
    expect(range.offsetY).toBe(97 * 28)
  })

  it('no se sale por el final', () => {
    const range = computeVisibleRange({ ...base, scrollTop: 3_162 * 28 })

    expect(range.end).toBe(3_162)
    expect(range.start).toBeLessThan(range.end)
  })

  // El rebote de las pantallas táctiles manda valores imposibles; sin acotarlos
  // la tabla se queda en blanco justo al rebotar.
  it('aguanta un scroll negativo o pasado del final', () => {
    const arriba = computeVisibleRange({ ...base, scrollTop: -400 })
    const abajo = computeVisibleRange({ ...base, scrollTop: 999_999 })

    expect(arriba.start).toBe(0)
    expect(arriba.offsetY).toBe(0)
    expect(abajo.end).toBe(3_162)
    expect(abajo.offsetY).toBeLessThanOrEqual(abajo.totalHeight)
  })

  describe('cuando no hay nada que medir', () => {
    // Antes de que el contenedor se mida no se pinta ninguna fila: pintar «unas
    // cuantas por si acaso» dejaría huecos en una pantalla alta.
    it('no pinta nada sin alto de contenedor', () => {
      const range = computeVisibleRange({ ...base, viewportHeight: 0 })

      expect(range.start).toBe(0)
      expect(range.end).toBe(0)
    })

    it('no pinta nada sin filas', () => {
      const range = computeVisibleRange({ ...base, rowCount: 0 })

      expect(range.end).toBe(0)
      expect(range.totalHeight).toBe(0)
    })
  })

  // El caso que de verdad importa: la ventana no crece con la tabla.
  it('pinta lo mismo con tres mil filas que con tres millones', () => {
    const pocas = computeVisibleRange({ ...base, rowCount: 3_000, scrollTop: 2_800 })
    const muchas = computeVisibleRange({
      ...base,
      rowCount: 3_000_000,
      scrollTop: 2_800,
    })

    expect(muchas.end - muchas.start).toBe(pocas.end - pocas.start)
  })
})
