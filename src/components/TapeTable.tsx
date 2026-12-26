/**
 * La tabla: el contenedor con scroll y la ventana visible. Fase 2.
 *
 * Se suscribe **solo al índice**, nunca a un precio. Eso significa que con el
 * mercado a pleno caudal y nadie tocando nada, este componente no renderiza:
 * renderizan las celdas visibles, que son catorce.
 *
 * El `scrollTop` no va en estado de React tal cual. Un evento de scroll puede
 * dispararse decenas de veces por cuadro y cada `setState` sería un render de la
 * tabla entera; se guarda en una referencia y se convierte en render una vez por
 * cuadro, que es exactamente el mismo trato que reciben los precios.
 */

import type { SymbolId } from '@/market/types'

export type TapeTableProps = {
  /** La fila abierta, que vive en `useState` porque la mueve una persona. */
  openSymbol: SymbolId | null
  onOpenSymbol: (symbol: SymbolId | null) => void
}
