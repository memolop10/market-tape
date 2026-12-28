/**
 * El estado de la conexión, para la insignia.
 *
 * Esto sí es estado de baja frecuencia y no tiene nada de malo: cambia cuando el
 * socket se abre, se cae o se rinde. El transporte además refresca la hora del
 * último mensaje como mucho una vez por segundo, así que esta suscripción no
 * puede provocar más de un render por segundo pase lo que pase con el caudal.
 */

import { useCallback, useSyncExternalStore } from 'react'
import { useMarketFeed } from '@/hooks/useMarketStore'
import type { ConnectionState } from '@/market/types'

export function useConnectionState(): ConnectionState {
  const feed = useMarketFeed()

  const subscribe = useCallback(
    (listener: () => void) => feed.onConnectionChange(listener),
    [feed],
  )

  const getSnapshot = useCallback(() => feed.getConnectionState(), [feed])

  return useSyncExternalStore(subscribe, getSnapshot)
}
