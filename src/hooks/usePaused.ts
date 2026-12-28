/**
 * Si la cinta está congelada.
 *
 * Un booleano y no un objeto: `getSnapshot` tiene que devolver algo que React
 * pueda comparar con `Object.is` sin crear nada nuevo, y la pausa no necesita
 * más. El canal es propio del feed —`onPauseChange`— y no el del estado de
 * conexión, porque ese se compara por identidad y añadirle un campo obligaría a
 * construir un objeto en cada lectura.
 *
 * Cambia cuando una persona pulsa el botón, así que esto no puede provocar más
 * renders que pulsaciones.
 */

import { useCallback, useSyncExternalStore } from 'react'
import { useMarketFeed } from '@/hooks/useMarketStore'

export function usePaused(): boolean {
  const feed = useMarketFeed()

  const subscribe = useCallback(
    (listener: () => void) => feed.onPauseChange(listener),
    [feed],
  )

  const getSnapshot = useCallback(() => feed.isPaused(), [feed])

  return useSyncExternalStore(subscribe, getSnapshot)
}
