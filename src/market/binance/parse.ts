/**
 * El parseo del camino caliente.
 *
 * Esta es la función que corre cientos de veces por segundo, así que es la que
 * no puede permitirse ni validación, ni copias intermedias, ni excepciones como
 * control de flujo: un mensaje que no se reconoce devuelve `null` y se tira.
 *
 * Da por hecho el endpoint `/ws` con `SUBSCRIBE`, donde los mensajes llegan
 * desnudos. Si alguien cambia a `/stream?streams=`, cada mensaje viene envuelto
 * en `{ stream, data }` y aquí **todo devolvería `null` sin un solo error**: la
 * pantalla se quedaría quieta y el socket conectado. Es el fallo más caro de
 * depurar de todo el proyecto, y por eso está escrito aquí.
 */

import type { QuotePatch, StreamEvent, Trade } from '@/market/types'
import type {
  WireBookTicker,
  WireMiniTicker,
  WireTrade,
} from '@/market/binance/wire'

/**
 * `Number()` y no `parseFloat()`: es más rápido y más estricto.
 *
 * El precio de aceptar un campo ausente es que `Number(undefined)` es `NaN` y
 * `Number('')` es 0, y aquí nadie lo va a comprobar. Es la contrapartida
 * consciente de no validar el stream: la forma se garantiza en la foto REST, que
 * sí pasa por Zod, y un cambio de formato de Binance se vería allí.
 */
export type PatchFromMiniTicker = (wire: WireMiniTicker) => QuotePatch

export const patchFromMiniTicker: PatchFromMiniTicker = (wire) => ({
  symbol: wire.s,
  last: Number(wire.c),
  open: Number(wire.o),
  high: Number(wire.h),
  low: Number(wire.l),
  volume: Number(wire.v),
  quoteVolume: Number(wire.q),
  updatedAt: wire.E,
})

/**
 * De lo alto del libro al parche.
 *
 * Solo toca `bid` y `ask`: el mejor precio de compra no es el último precio
 * cruzado, y escribirlo en `last` sería inventar una operación que no ocurrió.
 * Por eso tampoco mueve el parpadeo de la celda del precio.
 *
 * `updatedAt` va en cero porque el mensaje no trae hora. Ver `QuotePatch`.
 */
export type PatchFromBookTicker = (wire: WireBookTicker) => QuotePatch

export const patchFromBookTicker: PatchFromBookTicker = (wire) => ({
  symbol: wire.s,
  bid: Number(wire.b),
  ask: Number(wire.a),
  updatedAt: 0,
})

/**
 * De la operación cruda a la del dominio.
 *
 * `T` y no `E`: Binance manda la hora de la operación y la del evento por
 * separado, y la que importa en una cinta de operaciones es cuándo se cruzó, no
 * cuándo lo contó el servidor.
 */
export type TradeFromWire = (wire: WireTrade) => Trade

export const tradeFromWire: TradeFromWire = (wire) => ({
  symbol: wire.s,
  price: Number(wire.p),
  quantity: Number(wire.q),
  tradedAt: wire.T,
  buyerIsMaker: wire.m,
})

/**
 * De texto del socket a evento del dominio.
 *
 * Recibe la cadena y no un objeto ya parseado porque el `JSON.parse` es parte
 * del coste que la fase 4 mide: esconderlo arriba falsearía la comparación.
 *
 * Una operación también mueve el último precio de la tabla, pero esa traducción
 * no se hace aquí: el parseo dice qué llegó, y es el feed quien decide que una
 * operación se convierte además en un parche de precio. Mezclarlo obligaría a
 * esta función a devolver dos cosas por mensaje.
 */
export type ParseMessage = (data: string) => StreamEvent | null

export const parseMessage: ParseMessage = (data) => {
  let message: unknown
  try {
    message = JSON.parse(data)
  } catch {
    // Un mensaje truncado no puede tumbar el socket: se tira y el siguiente
    // llega en milisegundos.
    return null
  }

  // El array suelto es `!miniTicker@arr`. Se distingue por la forma y no por un
  // campo porque es lo único que Binance manda sin envoltorio ni nombre.
  if (Array.isArray(message)) {
    const patches: QuotePatch[] = new Array(message.length)
    for (let i = 0; i < message.length; i++) {
      patches[i] = patchFromMiniTicker(message[i] as WireMiniTicker)
    }
    return { type: 'quotes', patches }
  }

  if (typeof message !== 'object' || message === null) return null

  const event = message as {
    e?: string
    s?: string
    b?: string
    result?: readonly string[] | null
  }

  if (event.e === 'trade') {
    return { type: 'trade', trade: tradeFromWire(message as WireTrade) }
  }

  // `@bookTicker` es el único stream que llega sin `e`. Se reconoce por la
  // pareja símbolo + mejor compra, que es lo que lo distingue de la respuesta de
  // control; mirar solo `s` bastaría hoy y se rompería el día que Binance añada
  // otro stream mudo.
  if (typeof event.s === 'string' && typeof event.b === 'string') {
    return {
      type: 'quotes',
      patches: [patchFromBookTicker(message as WireBookTicker)],
    }
  }

  // Respuesta a `SUBSCRIBE`: `result` es `null` cuando salió bien y un array
  // cuando se preguntó por las suscripciones. Que exista la clave es la señal.
  if ('result' in event) {
    return {
      type: 'control',
      subscriptions: event.result ?? undefined,
    }
  }

  // `depthUpdate` cae aquí hasta la fase 5, y ahora puede hacerlo sin estropear
  // nada: el caudal de la fase 4 se arma con `@bookTicker`, que sí se procesa
  // entero. Medirlo con mensajes que el proyecto tira habría sido un truco, no
  // una demostración, y por eso se cambió de palanca en vez de contar más alto.
  return null
}
