/**
 * El buffer: lo que convierte cientos de mensajes por segundo en sesenta
 * vaciados.
 *
 * La idea entera cabe en una frase: si BTCUSDT cambia de precio nueve veces
 * dentro del mismo cuadro, la pantalla solo puede enseñar la novena. Las ocho
 * primeras no se encolan, se pisan. Por eso el buffer es un mapa por símbolo y
 * no una lista de eventos: el coste del vaciado depende de cuántos símbolos se
 * movieron, no de cuántos mensajes llegaron.
 */

import { TRADE_HISTORY } from '@/config'
import type { QuotePatch, SymbolId, Trade } from '@/market/types'

export type BufferedUpdates = {
  readonly patches: ReadonlyMap<SymbolId, QuotePatch>
  readonly trades: readonly Trade[]
  /**
   * Cuántos mensajes se fundieron para producir esto.
   *
   * Viaja con el lote en vez de preguntarse aparte porque es el numerador de la
   * medición: si quien aplica los cambios tuviera que acordarse de pedirlo, el
   * día que se le olvide el panel diría que entran 625 mensajes por segundo en
   * vez de 10.000, y el número quedaría mal justo hacia el lado que nos
   * favorece.
   */
  readonly received: number
}

export type UpdateBuffer = {
  /**
   * Funde el parche sobre el que ya hubiera de ese símbolo en este cuadro.
   *
   * El buffer **se adueña del objeto**: lo guarda y lo muta en las fusiones
   * siguientes, para no crear un objeto nuevo por mensaje. Quien lo pasa no
   * puede quedárselo.
   */
  push(patch: QuotePatch): void
  /**
   * Las operaciones sí se encolan: la cinta de la fila abierta enseña la
   * secuencia, y pisarlas la vaciaría.
   */
  pushTrade(trade: Trade): void
  /** Entrega lo acumulado y empieza a acumular de nuevo. */
  drain(): BufferedUpdates
  /** Cuántos símbolos esperan al próximo cuadro. Diagnóstico de la fase 4. */
  readonly pendingSymbols: number
  /** Mensajes recibidos desde el último vaciado: el numerador de la medición. */
  readonly receivedSinceDrain: number
}

export type CreateUpdateBuffer = () => UpdateBuffer

export const createUpdateBuffer: CreateUpdateBuffer = () => {
  // Dos juegos que se intercambian en cada vaciado, en vez de uno que se
  // limpia. Así lo que se entregó sigue siendo válido mientras se consume —no
  // se vacía bajo los pies de quien lo está recorriendo— y aun así no se crea
  // un mapa nuevo sesenta veces por segundo. El precio es el contrato: lo
  // entregado vale hasta el siguiente vaciado y ni un cuadro más.
  let patches = new Map<SymbolId, QuotePatch>()
  let spare = new Map<SymbolId, QuotePatch>()
  let trades: Trade[] = []
  let spareTrades: Trade[] = []
  let received = 0

  return {
    push(patch) {
      received++
      const current = patches.get(patch.symbol)
      if (!current) {
        patches.set(patch.symbol, patch)
        return
      }

      // Campo a campo y no con un bucle sobre las claves: esto corre cientos de
      // veces por segundo y `Object.keys` crearía un array por fusión.
      if (patch.open !== undefined) current.open = patch.open
      if (patch.high !== undefined) current.high = patch.high
      if (patch.low !== undefined) current.low = patch.low
      if (patch.volume !== undefined) current.volume = patch.volume
      if (patch.quoteVolume !== undefined) current.quoteVolume = patch.quoteVolume
      // El libro se pisa por orden de llegada y no por hora: `@bookTicker` no
      // manda ninguna, y dentro del mismo cuadro el último que llegó es el bueno.
      if (patch.bid !== undefined) current.bid = patch.bid
      if (patch.ask !== undefined) current.ask = patch.ask

      // El último precio es el único campo que no se pisa por orden de llegada,
      // sino por hora del dato. `!miniTicker@arr` resume el segundo anterior, así
      // que su `E` puede ser más viejo que el de una operación que llegó antes
      // en el mismo cuadro; sin esta guarda, el precio retrocedería un tick
      // durante un cuadro. Los agregados de 24 h sí se toman tal cual: son del
      // paquete más reciente, llegue cuando llegue.
      if (patch.last !== undefined && patch.updatedAt >= current.updatedAt) {
        current.last = patch.last
      }
      if (patch.updatedAt > current.updatedAt) current.updatedAt = patch.updatedAt
    },

    pushTrade(trade) {
      // No incrementa `received`: el feed convierte cada operación también en un
      // parche de precio, y contarla dos veces inflaría la medición de la fase 4
      // justo en el montaje que más mensajes mueve.
      trades.push(trade)

      // El tope existe por la pestaña en segundo plano. Ahí
      // `requestAnimationFrame` deja de dispararse pero el socket sigue
      // entregando: los parches no crecen porque se funden por símbolo, pero las
      // operaciones se encolan, y diez minutos de BTCUSDT detrás de otra pestaña
      // serían miles de objetos vivos. Se tiran las más viejas, que es lo que la
      // cinta descartaría igualmente.
      if (trades.length > TRADE_HISTORY) trades.splice(0, trades.length - TRADE_HISTORY)
    },

    drain() {
      const delivered = patches
      const deliveredTrades = trades
      const deliveredCount = received

      patches = spare
      spare = delivered
      trades = spareTrades
      spareTrades = deliveredTrades

      // Se limpia el juego que vuelve a estar en uso, no el que se entrega.
      patches.clear()
      trades.length = 0
      received = 0

      return { patches: delivered, trades: deliveredTrades, received: deliveredCount }
    },

    get pendingSymbols() {
      return patches.size
    },

    get receivedSinceDrain() {
      return received
    },
  }
}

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

export const createFlushScheduler: CreateFlushScheduler = (flush) => {
  let handle: number | null = null

  const tick = () => {
    // Se suelta el testigo **antes** de vaciar: si durante el vaciado llega un
    // precio y pide cuadro, tiene que poder reservar el siguiente. Soltarlo
    // después perdería esa petición y la tabla se quedaría un cuadro atrás con
    // el mercado movido.
    handle = null
    flush()
  }

  return {
    request() {
      if (handle === null) handle = requestAnimationFrame(tick)
    },
    stop() {
      if (handle !== null) {
        cancelAnimationFrame(handle)
        handle = null
      }
    },
  }
}
