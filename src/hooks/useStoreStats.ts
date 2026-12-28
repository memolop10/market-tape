/**
 * Las cifras del panel.
 *
 * Se suscribe a `subscribeStats`, que notifica como mucho una vez por segundo.
 * Es el único `hook` del proyecto que devuelve un objeto nuevo en cada
 * notificación, y puede permitírselo justo por eso: a 1 Hz, un render de un
 * panel pequeño no compite con nada.
 *
 * Por eso aquí hace falta `useState` y no `useSyncExternalStore`: este último
 * llama a `getSnapshot` en cada render y compararía objetos distintos cada vez.
 */

import { useEffect, useState } from 'react'
import { useMarketStore } from '@/hooks/useMarketStore'
import type { StoreStats } from '@/market/store'

export function useStoreStats(): StoreStats {
  const store = useMarketStore()
  const [stats, setStats] = useState<StoreStats>(() => store.getStats())

  useEffect(() => {
    return store.subscribeStats(() => {
      setStats(store.getStats())
    })
  }, [store])

  return stats
}
