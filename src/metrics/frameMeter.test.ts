import { describe, expect, it } from 'vitest'
import { FRAME_BUDGET_MS } from '@/config'
import { createFrameMeter } from '@/metrics/frameMeter'

/**
 * Un reloj de mentira, porque medir el tiempo de verdad haría la prueba frágil:
 * el mismo caso pasaría en una máquina y fallaría en la de la CI.
 */
function fakeClock(start = 0) {
  let value = start
  return {
    now: () => value,
    advance: (ms: number) => {
      value += ms
    },
    /** Avanza el reloj desde dentro del vaciado, para fingir que tardó. */
    spend: (ms: number) => () => {
      value += ms
    },
  }
}

describe('createFrameMeter', () => {
  it('cronometra el vaciado', () => {
    const clock = fakeClock()
    const meter = createFrameMeter({ now: clock.now })

    meter.measureFlush(clock.spend(7))

    expect(meter.stats().lastFlushMs).toBe(7)
  })

  it('atribuye los mensajes al vaciado que los entregó', () => {
    const clock = fakeClock()
    const meter = createFrameMeter({ now: clock.now })

    meter.recordMessages(40)
    meter.recordMessages(11)
    meter.measureFlush(clock.spend(2))

    const stats = meter.stats()

    expect(stats.messagesPerSecond).toBe(51)
    expect(stats.flushesPerSecond).toBe(1)
  })

  it('no cuenta dos veces los mensajes del vaciado anterior', () => {
    const clock = fakeClock()
    const meter = createFrameMeter({ now: clock.now })

    meter.recordMessages(40)
    meter.measureFlush(clock.spend(1))
    clock.advance(16)
    meter.recordMessages(5)
    meter.measureFlush(clock.spend(1))

    expect(meter.stats().messagesPerSecond).toBe(45)
    expect(meter.stats().flushesPerSecond).toBe(2)
  })

  // Lo que la media esconde es justo lo que se busca.
  it('enseña el peor cuadro y la mediana por separado', () => {
    const clock = fakeClock()
    const meter = createFrameMeter({ now: clock.now })

    for (const ms of [2, 2, 2, 40, 2]) {
      meter.measureFlush(clock.spend(ms))
      clock.advance(10)
    }

    const stats = meter.stats()

    expect(stats.worstFlushMs).toBe(40)
    expect(stats.medianFlushMs).toBe(2)
  })

  // Es la cifra que decide si el proyecto cumple lo que afirma.
  it('cuenta los vaciados que se pasaron del presupuesto', () => {
    const clock = fakeClock()
    const meter = createFrameMeter({ now: clock.now })

    for (const ms of [5, FRAME_BUDGET_MS + 1, 5, FRAME_BUDGET_MS + 9]) {
      meter.measureFlush(clock.spend(ms))
      clock.advance(10)
    }

    expect(meter.stats().overBudgetFlushes).toBe(2)
  })

  describe('la ventana de un segundo', () => {
    it('olvida lo que pasó hace más de un segundo', () => {
      const clock = fakeClock()
      const meter = createFrameMeter({ now: clock.now })

      meter.recordMessages(100)
      meter.measureFlush(clock.spend(40))

      clock.advance(1_500)
      meter.recordMessages(3)
      meter.measureFlush(clock.spend(2))

      const stats = meter.stats()

      expect(stats.flushesPerSecond).toBe(1)
      expect(stats.messagesPerSecond).toBe(3)
      expect(stats.worstFlushMs).toBe(2)
    })

    it('se queda a cero cuando no entra nada, sin olvidar el último vaciado', () => {
      const clock = fakeClock()
      const meter = createFrameMeter({ now: clock.now })

      meter.recordMessages(10)
      meter.measureFlush(clock.spend(9))
      clock.advance(5_000)

      const stats = meter.stats()

      expect(stats.flushesPerSecond).toBe(0)
      expect(stats.messagesPerSecond).toBe(0)
      expect(stats.worstFlushMs).toBe(0)
      // Con el mercado quieto, el último vaciado que hubo sigue siendo el último.
      expect(stats.lastFlushMs).toBe(9)
    })

    // El anillo es de tamaño fijo: media hora de sesión no puede hacerlo crecer.
    it('aguanta más vaciados de los que caben sin crecer ni descuadrarse', () => {
      const clock = fakeClock()
      const meter = createFrameMeter({ now: clock.now })

      // Diez segundos a 60 Hz: 600 vaciados en un anillo de 128.
      for (let i = 0; i < 600; i++) {
        meter.recordMessages(1)
        meter.measureFlush(clock.spend(1))
        clock.advance(15)
      }

      const stats = meter.stats()

      // En el último segundo caben unos 62 cuadros de 16 ms.
      expect(stats.flushesPerSecond).toBeGreaterThan(55)
      expect(stats.flushesPerSecond).toBeLessThanOrEqual(63)
      expect(stats.messagesPerSecond).toBe(stats.flushesPerSecond)
    })
  })
})
