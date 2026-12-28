import { describe, expect, it } from 'vitest'
import { readRenderMode, readStreamCount, WARM_STREAMS } from '@/config'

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

describe('readStreamCount', () => {
  // La perilla existe para medir: sin poder mover el caudal, la comparación
  // contra `?render=full` es «va» o «se congela», que no es una tabla.
  it('lee cuántos pares calentar', () => {
    expect(readStreamCount('?streams=50')).toBe(50)
    expect(readStreamCount('?render=full&streams=0')).toBe(0)
  })

  it('usa el valor del proyecto cuando no se pide nada', () => {
    expect(readStreamCount('')).toBe(WARM_STREAMS)
    expect(readStreamCount('?render=full')).toBe(WARM_STREAMS)
  })

  // Un parámetro de la URL no puede tumbar el socket pidiendo más streams de
  // los que admite la conexión, ni dejar la tabla sin caudal con un disparate.
  it('acota lo imposible en vez de obedecerlo', () => {
    expect(readStreamCount('?streams=99999')).toBe(512)
    expect(readStreamCount('?streams=-5')).toBe(WARM_STREAMS)
    expect(readStreamCount('?streams=muchos')).toBe(WARM_STREAMS)
    expect(readStreamCount('?streams=12.9')).toBe(12)
  })
})
