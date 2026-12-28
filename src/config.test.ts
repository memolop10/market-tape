import { describe, expect, it } from 'vitest'
import { readRenderMode } from '@/config'

describe('readRenderMode', () => {
  // `?render=full` es la mitad de la demostración: sin el antes, la mejora solo
  // se puede contar, no enseñar.
  it('reconoce el modo de fuerza bruta', () => {
    expect(readRenderMode('?render=full')).toBe('full')
    expect(readRenderMode('?symbol=BTCUSDT&render=full')).toBe('full')
  })

  it('usa el modo normal cuando no se pide nada', () => {
    expect(readRenderMode('')).toBe('tuned')
    expect(readRenderMode('?symbol=BTCUSDT')).toBe('tuned')
  })

  // Un parámetro escrito mal no puede dejar la pantalla sin pintar.
  it('cae en el modo normal ante cualquier otro valor', () => {
    expect(readRenderMode('?render=ful')).toBe('tuned')
    expect(readRenderMode('?render=')).toBe('tuned')
    expect(readRenderMode('?render=FULL')).toBe('tuned')
  })
})
