/**
 * El medidor. Es lo que convierte «optimización de rendimiento» en una cifra.
 *
 * Se escribe antes que la tabla a propósito: un medidor escrito después se
 * escribe sabiendo qué número se quiere ver, y acaba midiendo el número que
 * queda bien en vez del que duele.
 *
 * Dos reglas que condicionan todo lo de abajo:
 *
 * 1. **El medidor no puede costar.** Va dentro del vaciado, sesenta veces por
 *    segundo: nada de arrays que crezcan, nada de objetos por muestra. Un anillo
 *    de tamaño fijo que se sobrescribe.
 * 2. **Una media de toda la sesión no sirve.** Esconde justo lo que se busca: el
 *    tirón de hace diez segundos desaparece en el promedio de diez minutos. La
 *    ventana es de un segundo, y se enseña el peor cuadro además de la mediana.
 */

import { FRAME_BUDGET_MS } from '@/config'

export type FrameStats = {
  /** Mensajes que entraron en el último segundo. */
  messagesPerSecond: number
  /** Vaciados en el último segundo. El techo es la frecuencia de la pantalla. */
  flushesPerSecond: number
  /** Cuánto tardó el último vaciado, con el reordenado incluido. */
  lastFlushMs: number
  /** El peor vaciado del último segundo. */
  worstFlushMs: number
  /** La mediana, para que un pico no se lea como si fuera lo normal. */
  medianFlushMs: number
  /** Cuántos vaciados se pasaron del presupuesto del cuadro. Es el que importa. */
  overBudgetFlushes: number
}

export type FrameMeter = {
  /** Suma mensajes recibidos. Se le atribuyen al vaciado que los entregue. */
  recordMessages(count: number): void
  /**
   * Cronometra un vaciado y lo registra.
   *
   * El cronómetro vive aquí y no en quien vacía para que haya un solo sitio con
   * `performance.now()`, y para que las pruebas puedan inyectar el reloj en vez
   * de fingir el tiempo a lo global.
   */
  measureFlush(flush: () => void): void
  stats(): FrameStats
}

export type CreateFrameMeter = (options?: { now?: () => number }) => FrameMeter

/**
 * Tamaño del anillo. A 60 Hz sobran 128 huecos para la ventana de un segundo, y
 * dejan margen para una pantalla de 120 Hz sin tocar nada.
 */
const CAPACITY = 128

const WINDOW_MS = 1_000

export const createFrameMeter: CreateFrameMeter = (options) => {
  const now = options?.now ?? (() => performance.now())

  // Tres arrays de números en vez de un array de objetos: así no se crea un
  // objeto por vaciado, que a sesenta por segundo es basura que el recolector
  // acaba cobrando en mitad de un scroll.
  const at = new Float64Array(CAPACITY)
  const durations = new Float64Array(CAPACITY)
  const messages = new Int32Array(CAPACITY)

  let cursor = 0
  let filled = 0
  let pendingMessages = 0
  let lastFlushMs = 0

  return {
    recordMessages(count) {
      pendingMessages += count
    },

    measureFlush(flush) {
      const started = now()
      flush()
      const elapsed = now() - started

      at[cursor] = started
      durations[cursor] = elapsed
      // Los mensajes se le atribuyen al vaciado que los entregó, no al instante
      // en que llegaron. Es la lectura honesta: lo que mide el panel es cuántos
      // mensajes acabaron en pantalla por segundo.
      messages[cursor] = pendingMessages
      pendingMessages = 0
      lastFlushMs = elapsed

      cursor = (cursor + 1) % CAPACITY
      if (filled < CAPACITY) filled++
    },

    stats() {
      const cutoff = now() - WINDOW_MS
      let messagesPerSecond = 0
      let flushesPerSecond = 0
      let worstFlushMs = 0
      let overBudgetFlushes = 0
      // Este array sí se crea, pero `stats()` la llama el panel una vez por
      // segundo, no el vaciado: ahí sesenta números no son nada.
      const window: number[] = []

      // Hacia atrás desde la muestra más reciente: en cuanto una cae fuera de la
      // ventana, las anteriores también. No hace falta recorrer el anillo entero.
      for (let i = 1; i <= filled; i++) {
        const index = (cursor - i + CAPACITY) % CAPACITY
        if (at[index] < cutoff) break

        flushesPerSecond++
        messagesPerSecond += messages[index]
        const duration = durations[index]
        window.push(duration)
        if (duration > worstFlushMs) worstFlushMs = duration
        if (duration > FRAME_BUDGET_MS) overBudgetFlushes++
      }

      window.sort((a, b) => a - b)
      const medianFlushMs =
        window.length === 0 ? 0 : (window[(window.length - 1) >> 1] + window[window.length >> 1]) / 2

      return {
        messagesPerSecond,
        flushesPerSecond,
        // No se pone a cero cuando no hubo vaciados en el último segundo: el
        // último vaciado que hubo sigue siendo el último que hubo, y con el
        // mercado quieto esa es la lectura correcta.
        lastFlushMs,
        worstFlushMs,
        medianFlushMs,
        overBudgetFlushes,
      }
    },
  }
}
