/**
 * Las operaciones del símbolo abierto, para la cinta. Fase 5.
 *
 * Devuelve el array del almacén tal cual, sin copiarlo ni invertirlo: a quince
 * operaciones por segundo, un `slice().reverse()` por render es basura que el
 * recolector acaba cobrando en mitad de un scroll. El almacén ya lo guarda en el
 * orden en que se pinta.
 */

import type { SymbolId, Trade } from '@/market/types'

export type UseTrades = (symbol: SymbolId | null) => readonly Trade[]
