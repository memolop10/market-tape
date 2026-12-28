import { describe, expect, it } from 'vitest'
import { BACKOFF, nextDelay } from '@/market/reconnect'

/** Sin azar: devuelve el centro del rango, que es la espera limpia. */
const sinAzar = () => 0.5

describe('nextDelay', () => {
  it('dobla la espera en cada intento', () => {
    const esperas = [1, 2, 3, 4, 5].map((intento) =>
      nextDelay(intento, BACKOFF, sinAzar),
    )

    expect(esperas).toEqual([1_000, 2_000, 4_000, 8_000, 16_000])
  })

  // Sin tope, el séptimo intento esperaría un minuto y el décimo ocho.
  it('no pasa del tope por mucho que se insista', () => {
    expect(nextDelay(6, BACKOFF, sinAzar)).toBe(30_000)
    expect(nextDelay(20, BACKOFF, sinAzar)).toBe(30_000)
  })

  it('trata el primer intento como el primero aunque llegue como cero', () => {
    expect(nextDelay(0, BACKOFF, sinAzar)).toBe(1_000)
  })

  // El motivo de que el azar exista: si todos los navegadores abiertos
  // reintentaran a la vez, el tope de conexiones por IP convertiría una caída de
  // dos segundos en una de cinco minutos, y la causaríamos nosotros.
  describe('el azar', () => {
    it('reparte las esperas en una cuarta parte arriba y abajo', () => {
      expect(nextDelay(1, BACKOFF, () => 0)).toBe(750)
      expect(nextDelay(1, BACKOFF, () => 1)).toBe(1_250)
    })

    it('nunca se sale del margen, con cualquier semilla', () => {
      for (let i = 0; i < 200; i++) {
        const espera = nextDelay(3, BACKOFF, Math.random)
        expect(espera).toBeGreaterThanOrEqual(3_000)
        expect(espera).toBeLessThanOrEqual(5_000)
      }
    })

    it('no produce dos veces la misma espera seguida', () => {
      const esperas = new Set(
        Array.from({ length: 50 }, () => nextDelay(4, BACKOFF, Math.random)),
      )

      // Con 50 tiradas sobre un rango de 4.000 ms, que salieran todas iguales
      // significaría que el azar no se está aplicando.
      expect(esperas.size).toBeGreaterThan(10)
    })
  })
})
