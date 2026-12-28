/**
 * El índice visible: filtrar y ordenar los símbolos.
 *
 * Esta función es la que decide si el proyecto cumple lo que afirma. Corre
 * dentro del vaciado, una vez por cuadro, sobre más de tres mil símbolos, con
 * dieciséis milisegundos de presupuesto compartidos con todo lo demás. De ahí
 * tres decisiones:
 *
 * - Devuelve **la misma referencia** si el orden resultante no cambió. Es lo que
 *   permite que `subscribeIndex` no dispare un render cuando lo único que se
 *   movió fue un precio que no altera la posición de nadie.
 * - Ordena un array de símbolos, no de cotizaciones: mover cadenas es más barato
 *   que mover objetos.
 * - El valor por el que se ordena se calcula **una vez por símbolo**, antes de
 *   ordenar. Calcularlo dentro del comparador serían dos cuentas por
 *   comparación, y con tres mil filas son unas setenta mil cuentas por cuadro en
 *   lugar de tres mil.
 */

import type { Filter, Quote, Sort, SymbolId } from '@/market/types'

/**
 * La variación de 24 h, en tanto por ciento.
 *
 * No se guarda en `Quote` porque es derivada. La guarda del cero no es
 * defensiva de más: un par recién listado puede traer apertura en cero, y una
 * división por cero mandaría `Infinity` al comparador, que colocaría esa fila la
 * primera de la tabla para siempre.
 */
export type ChangePercent = (quote: Quote) => number

export const changePercent: ChangePercent = (quote) =>
  quote.open === 0 ? 0 : ((quote.last - quote.open) / quote.open) * 100

/**
 * El spread, en puntos básicos.
 *
 * Derivado como la variación, y por el mismo motivo: guardarlo obligaría a
 * recalcularlo en cada parche del libro para que no se desincronice, y son unas
 * mil llegadas por segundo.
 *
 * `NaN` cuando no hay libro —un par sin él trae ceros— porque cero no es un
 * spread estrecho, es la ausencia de dato, y colocaría ese par como el más
 * líquido de la tabla.
 */
export type SpreadBps = (quote: Quote) => number

export const spreadBps: SpreadBps = (quote) =>
  quote.bid > 0 && quote.ask > 0 && quote.ask >= quote.bid
    ? ((quote.ask - quote.bid) / quote.ask) * 10_000
    : Number.NaN

export type BuildIndex = (args: {
  quotes: ReadonlyMap<SymbolId, Quote>
  sort: Sort
  filter: Filter
  /** El índice del cuadro anterior, para poder devolverlo tal cual si no cambió. */
  previous: readonly SymbolId[]
}) => readonly SymbolId[]

function sortValue(quote: Quote, key: Sort['key']): number {
  switch (key) {
    case 'last':
      return quote.last
    case 'changePercent':
      return changePercent(quote)
    case 'quoteVolume':
      return quote.quoteVolume
    case 'symbol':
      // El símbolo no es un número; esta rama no se usa y existe para que
      // TypeScript cierre el `switch` sin un `default` que se trague un caso
      // nuevo en silencio.
      return 0
  }
}

export const buildIndex: BuildIndex = ({ quotes, sort, filter, previous }) => {
  const symbols: SymbolId[] = []

  for (const [symbol, quote] of quotes) {
    if (filter.quoteAsset !== null && !symbol.endsWith(filter.quoteAsset)) continue
    if (filter.query !== '' && !symbol.includes(filter.query)) continue
    // Un símbolo sin precio no entra en la tabla: la foto ya descarta los pares
    // retirados, pero el stream puede traer uno a cero.
    if (quote.last === 0) continue
    symbols.push(symbol)
  }

  if (sort.key === 'symbol') {
    symbols.sort()
    if (sort.direction === 'desc') symbols.reverse()
  } else {
    // Los valores, una vez por símbolo y no una vez por comparación.
    const values = new Map<SymbolId, number>()
    for (const symbol of symbols) {
      values.set(symbol, sortValue(quotes.get(symbol)!, sort.key))
    }
    const factor = sort.direction === 'asc' ? 1 : -1
    symbols.sort((a, b) => {
      const diff = values.get(a)! - values.get(b)!
      // El desempate por símbolo no es cosmético: sin él, dos filas con el mismo
      // volumen cambiarían de sitio entre cuadros según cómo le diera al
      // ordenador, y la tabla temblaría sola.
      return diff !== 0 ? diff * factor : a < b ? -1 : a > b ? 1 : 0
    })
  }

  return sameOrder(previous, symbols) ? previous : symbols
}

/**
 * Comparar los dos órdenes cuesta tres mil comparaciones de cadena; volver a
 * renderizar la tabla porque la referencia cambió cuesta mucho más.
 */
function sameOrder(a: readonly SymbolId[], b: readonly SymbolId[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}
