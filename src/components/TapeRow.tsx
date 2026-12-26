/**
 * Una fila. Fase 2.
 *
 * Deliberadamente tonta: no se suscribe a ningún precio y no sabe cuál es el de
 * su símbolo. Sus props solo cambian cuando el índice cambia de orden o cuando
 * se abre otra fila, así que con `memo` no renderiza aunque su símbolo esté
 * cotizando cien veces por segundo.
 *
 * Si alguna vez hace falta leer un precio aquí para decidir algo —un color de
 * fondo, un icono—, es señal de que ese algo pertenece a una celda.
 */

import type { SymbolId } from '@/market/types'

export type TapeRowProps = {
  symbol: SymbolId
  /** Posición dentro del índice: la lee el teclado y el `aria-rowindex`. */
  index: number
  isOpen: boolean
  onOpen: (symbol: SymbolId) => void
}
