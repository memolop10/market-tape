/**
 * El índice visible: qué símbolos hay y en qué orden.
 *
 * Lo usa la tabla y nadie más. Renderiza cuando el orden cambia de verdad, no
 * cuando cambia un precio: el almacén devuelve la misma referencia mientras el
 * índice resultante sea el mismo, y de eso depende que ordenar por volumen no
 * acabe renderizando la tabla sesenta veces por segundo.
 */

import { useCallback, useSyncExternalStore } from 'react'
import { useMarketStore } from '@/hooks/useMarketStore'
import type { SymbolId } from '@/market/types'

export function useVisibleIndex(): readonly SymbolId[] {
  const store = useMarketStore()

  const subscribe = useCallback(
    (listener: () => void) => store.subscribeIndex(listener),
    [store],
  )

  const getSnapshot = useCallback(() => store.getIndex(), [store])

  return useSyncExternalStore(subscribe, getSnapshot)
}
