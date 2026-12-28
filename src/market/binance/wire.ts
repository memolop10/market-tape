/**
 * Lo que Binance manda por el cable, tal cual.
 *
 * Los nombres son de una letra y **todos los valores numéricos llegan como
 * texto**. Estos tipos existen para que el parseo a mano no invente campos: son
 * la única descripción fiable del formato, porque la documentación de Binance
 * describe streams que ya no entregan nada.
 *
 * Nada de esto cruza la frontera de `binance/`. Fuera se usa `Quote`.
 */

/** Paquete de `!miniTicker@arr`: un símbolo que se movió en el último segundo. */
export type WireMiniTicker = {
  e: '24hrMiniTicker'
  /** Hora del evento, en ms. */
  E: number
  /** Símbolo, en mayúsculas. */
  s: string
  /** Último precio. */
  c: string
  /** Apertura de la ventana de 24 h. No hay variación: se calcula `(c - o) / o`. */
  o: string
  h: string
  l: string
  /** Volumen en moneda base. */
  v: string
  /** Volumen en moneda de cotización. */
  q: string
}

/** Mensaje de `<símbolo>@trade`: una operación. */
export type WireTrade = {
  e: 'trade'
  E: number
  s: string
  /** Identificador de la operación. */
  t: number
  /** Precio. */
  p: string
  /** Cantidad. */
  q: string
  /** Hora de la operación, distinta de `E`. */
  T: number
  /** `true` si el comprador era el que estaba en el libro. */
  m: boolean
  /** Campo heredado de Binance, siempre `true`. Se ignora. */
  M: boolean
}

/**
 * Mensaje de `<símbolo>@depth@100ms`: lo que cambió del libro.
 *
 * `U` y `u` son el principio y el fin del tramo de actualizaciones que trae, y
 * son lo que permite saber si encaja con la foto REST o si se perdió algo. Los
 * escalones vienen como pares `[precio, cantidad]` de texto, y cantidad `"0"`
 * significa que el escalón desaparece.
 */
export type WireDepthUpdate = {
  e: 'depthUpdate'
  E: number
  s: string
  U: number
  u: number
  b: readonly (readonly [string, string])[]
  a: readonly (readonly [string, string])[]
}

/**
 * Mensaje de `<símbolo>@bookTicker`: lo alto del libro.
 *
 * **No trae `e` ni `E`.** Se reconoce por tener símbolo y precio de compra, que
 * es la única forma porque Binance no le pone nombre de evento. Tampoco trae
 * hora: la del parche va en cero a propósito.
 */
export type WireBookTicker = {
  /** Identificador de actualización del libro. No se usa; está para no mentir. */
  u: number
  s: string
  /** Mejor compra y su cantidad. */
  b: string
  B: string
  /** Mejor venta y su cantidad. */
  a: string
  A: string
}

/** Respuesta a `SUBSCRIBE`, `UNSUBSCRIBE` o `LIST_SUBSCRIPTIONS`. */
export type WireControlResponse = {
  result: null | readonly string[]
  id: number
}

/**
 * Cualquier cosa que puede venir por el socket.
 *
 * El array suelto es `!miniTicker@arr` sobre el endpoint `/ws` con
 * `SUBSCRIBE`: llega sin envoltorio ni nombre de stream, así que distinguirlo
 * es cuestión de `Array.isArray`, no de mirar un campo.
 */
export type WireMessage =
  | readonly WireMiniTicker[]
  | WireTrade
  | WireBookTicker
  | WireDepthUpdate
  | WireControlResponse

/** Petición de suscripción. Un solo mensaje puede traer cientos de streams. */
export type WireSubscribeRequest = {
  method: 'SUBSCRIBE' | 'UNSUBSCRIBE'
  params: readonly string[]
  id: number
}
