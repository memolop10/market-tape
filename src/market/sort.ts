/**
 * El índice visible: filtrar y ordenar los símbolos. Pendiente de la fase 2.
 *
 * Esta función es la que decide si el proyecto cumple lo que afirma. Corre
 * dentro del vaciado, una vez por cuadro, sobre casi cuatro mil símbolos, con
 * catorce milisegundos de presupuesto compartidos con todo lo demás. De ahí dos
 * decisiones:
 *
 * - Devuelve **la misma referencia** si el orden resultante no cambió. Es lo que
 *   permite que `subscribeIndex` no dispare un render cuando lo único que se
 *   movió fue un precio que no altera la posición de nadie.
 * - Ordena un array de símbolos, no de cotizaciones: mover cadenas es más barato
 *   que mover objetos, y el comparador lee del mapa del almacén.
 */

import type { Filter, Quote, Sort, SymbolId } from '@/market/types'

export type BuildIndex = (args: {
  quotes: ReadonlyMap<SymbolId, Quote>
  sort: Sort
  filter: Filter
  /** El índice del cuadro anterior, para poder devolverlo tal cual si no cambió. */
  previous: readonly SymbolId[]
}) => readonly SymbolId[]

/**
 * La variación de 24 h, en tanto por ciento.
 *
 * No se guarda en `Quote` porque es derivada, pero el comparador la pide por
 * cada par de filas: si resulta cara, se cachea por símbolo dentro del vaciado,
 * nunca en la celda.
 */
export type ChangePercent = (quote: Quote) => number
