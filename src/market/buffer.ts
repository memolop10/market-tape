/**
 * El buffer: lo que convierte cientos de mensajes por segundo en sesenta
 * vaciados. Pendiente de la fase 1.
 *
 * La idea entera cabe en una frase: si BTCUSDT cambia de precio nueve veces
 * dentro del mismo cuadro, la pantalla solo puede enseñar la novena. Las ocho
 * primeras no se encolan, se pisan. Por eso el buffer es un mapa por símbolo y
 * no una lista de eventos: el coste del vaciado depende de cuántos símbolos se
 * movieron, no de cuántos mensajes llegaron.
 */

import type { QuotePatch, SymbolId, Trade } from '@/market/types'

export type UpdateBuffer = {
  /** Funde el parche sobre el que ya hubiera de ese símbolo en este cuadro. */
  push(patch: QuotePatch): void
  /**
   * Las operaciones sí se encolan: la cinta de la fila abierta enseña la
   * secuencia, y pisarlas la vaciaría. Solo se guardan las de los símbolos
   * suscritos, que son uno o dos, con un tope por símbolo.
   */
  pushTrade(trade: Trade): void
  /**
   * Entrega lo acumulado y se vacía.
   *
   * Devuelve el mismo mapa reutilizado entre cuadros para no crear basura
   * sesenta veces por segundo: quien lo recibe tiene que consumirlo ahí mismo y
   * no guardarse la referencia.
   */
  drain(): BufferedUpdates
  /** Cuántos símbolos esperan al próximo cuadro. Diagnóstico de la fase 4. */
  readonly pendingSymbols: number
  /** Mensajes recibidos desde el último vaciado: el numerador de la medición. */
  readonly receivedSinceDrain: number
}

export type BufferedUpdates = {
  readonly patches: ReadonlyMap<SymbolId, QuotePatch>
  readonly trades: readonly Trade[]
}

export type CreateUpdateBuffer = () => UpdateBuffer

/**
 * El reloj del vaciado: un `requestAnimationFrame` por cuadro, ni más ni menos.
 *
 * Está separado del buffer para que las pruebas puedan vaciarlo a mano, sin
 * `jsdom` fingiendo cuadros, y para que el modo `?render=full` de la fase 4
 * pueda saltárselo entero y enseñar el antes.
 */
export type FlushScheduler = {
  /** Pide un vaciado para el próximo cuadro. Repetirla no encola dos. */
  request(): void
  stop(): void
}

export type CreateFlushScheduler = (flush: () => void) => FlushScheduler
