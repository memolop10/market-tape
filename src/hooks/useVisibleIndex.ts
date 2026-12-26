/**
 * El índice visible: qué símbolos hay y en qué orden. Fase 2.
 *
 * Lo usa la tabla y nadie más. Renderiza cuando el orden cambia de verdad, no
 * cuando cambia un precio: el almacén devuelve la misma referencia mientras el
 * índice resultante sea el mismo, y de eso depende que ordenar por variación de
 * 24 h no acabe renderizando la tabla sesenta veces por segundo.
 */

import type { SymbolId } from '@/market/types'

export type UseVisibleIndex = () => readonly SymbolId[]
