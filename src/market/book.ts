/**
 * El libro local: la pieza donde casi todo el mundo se equivoca.
 *
 * `@depth@100ms` no manda el libro, manda **lo que cambió**. Juntar eso con la
 * foto REST tiene reglas, y saltárselas no da un error: da un libro que se
 * desvía poco a poco del real y que nadie nota hasta que el spread sale
 * negativo. Las reglas, tal y como las publica Binance:
 *
 * 1. Lo que llegue con `lastId` anterior o igual a la foto es viejo: se tira.
 * 2. El **primer** mensaje que se aplica tiene que contener el hueco siguiente
 *    a la foto, es decir `firstId <= fotoId + 1 <= lastId`. Esto existe porque
 *    el socket ya estaba entregando mientras la foto viajaba por HTTP.
 * 3. A partir de ahí, cada mensaje tiene que empezar justo donde acabó el
 *    anterior: `firstId === lastId_anterior + 1`. Si no, se perdió un tramo y
 *    **el libro ya no es de fiar**: hay que pedir la foto otra vez.
 * 4. Cantidad cero no es un escalón vacío: es un escalón que desaparece.
 *
 * Por eso esto es una función pura con estado explícito y no un objeto que se
 * las apaña: las cuatro reglas se prueban con números, sin socket y sin red.
 *
 * El libro se **muta** en vez de copiarse: son hasta mil escalones por lado y
 * llegan diez mensajes por segundo. Lo que se publica hacia fuera es otra cosa
 * —`topOfBook`—, que sí es un objeto nuevo cada vez para que quien lo lea pueda
 * comparar por identidad.
 */

import type { BookLevel, DepthUpdate, OrderBook, SymbolId } from '@/market/types'

export type LocalBook = {
  symbol: SymbolId
  /** El último identificador aplicado. Es el estado de la secuencia. */
  lastUpdateId: number
  /**
   * Si ya entró el primer mensaje bueno.
   *
   * Hasta entonces la regla es la 2 —encajar con la foto— y después la 3
   * —encadenar—. Son dos reglas distintas y confundirlas es lo que hace que un
   * libro arranque con un hueco.
   */
  synced: boolean
  /** Precio → cantidad. Mapa y no array: el cambio llega por precio. */
  bids: Map<number, number>
  asks: Map<number, number>
}

export type BookSnapshot = {
  lastUpdateId: number
  bids: readonly BookLevel[]
  asks: readonly BookLevel[]
}

/** Qué pasó con un mensaje, para que quien lo aplica pueda reaccionar. */
export type ApplyResult =
  | 'applied'
  /** Más viejo que la foto, o todavía no encaja con ella. Normal al arrancar. */
  | 'ignored'
  /** Se perdió un tramo: el libro dejó de ser de fiar y toca pedir la foto. */
  | 'gap'

function levelsToMap(levels: readonly BookLevel[]): Map<number, number> {
  const map = new Map<number, number>()
  for (const level of levels) {
    // La foto también puede traer ceros tras un cambio de listado.
    if (level.quantity > 0) map.set(level.price, level.quantity)
  }
  return map
}

export function createLocalBook(
  symbol: SymbolId,
  snapshot: BookSnapshot,
): LocalBook {
  return {
    symbol,
    lastUpdateId: snapshot.lastUpdateId,
    synced: false,
    bids: levelsToMap(snapshot.bids),
    asks: levelsToMap(snapshot.asks),
  }
}

function applyLevels(side: Map<number, number>, levels: readonly BookLevel[]) {
  for (const level of levels) {
    // Regla 4: cero borra. Guardarlo pintaría un escalón de cantidad cero, que
    // en una escalera se lee como «hay oferta aquí» y no la hay.
    if (level.quantity === 0) side.delete(level.price)
    else side.set(level.price, level.quantity)
  }
}

export function applyDepthUpdate(
  book: LocalBook,
  update: DepthUpdate,
): ApplyResult {
  // Regla 1.
  if (update.lastId <= book.lastUpdateId) return 'ignored'

  const expected = book.lastUpdateId + 1

  if (book.synced) {
    // Regla 3.
    if (update.firstId !== expected) return 'gap'
  } else {
    // Regla 2: el mensaje tiene que *contener* el hueco siguiente a la foto.
    // Si empieza más allá, el tramo intermedio se perdió mientras la foto
    // viajaba y pedirla otra vez es lo único honesto.
    if (update.firstId > expected) return 'gap'
    book.synced = true
  }

  applyLevels(book.bids, update.bids)
  applyLevels(book.asks, update.asks)
  book.lastUpdateId = update.lastId
  return 'applied'
}

/**
 * Los mejores escalones de cada lado, ya ordenados y listos para pintar.
 *
 * Ordenar mil escalones diez veces por segundo cuesta menos que mantener dos
 * estructuras ordenadas a mano, y se hace **una vez por cuadro**, no por
 * mensaje: quien llama a esto es el vaciado.
 */
export function topOfBook(book: LocalBook, depth: number): OrderBook {
  const bids: BookLevel[] = []
  const asks: BookLevel[] = []

  for (const [price, quantity] of book.bids) bids.push({ price, quantity })
  for (const [price, quantity] of book.asks) asks.push({ price, quantity })

  bids.sort((a, b) => b.price - a.price)
  asks.sort((a, b) => a.price - b.price)

  return {
    symbol: book.symbol,
    bids: bids.slice(0, depth),
    asks: asks.slice(0, depth),
  }
}
