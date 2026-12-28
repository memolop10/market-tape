/**
 * Las dos piezas del modo de fuerza bruta: si está puesto y su contador.
 *
 * `?render=full` no es un tablero aparte, es este mismo con las dos decisiones
 * del proyecto desactivadas a la vez, porque las dos se tapan entre sí:
 *
 * - **Sin suscripción por clave.** El contador del almacén sube con cada lote,
 *   baja como prop hasta las filas y les rompe el `memo`: un render del árbol
 *   por mensaje, que es el `setState` por mensaje que escribe casi todo el
 *   mundo.
 * - **Sin virtualización.** Se pintan las 741 filas, no las 29 que caben.
 *
 * Desactivar solo la primera no demuestra nada, y está medido: con la ventana
 * visible puesta, renderizar 29 filas ciento veintiocho veces por segundo no le
 * cuesta nada a una máquina de hoy —cero tareas largas—. El coste de la versión
 * ingenua no es renderizar seguido, es renderizar seguido **todo**.
 *
 * En el modo normal esto devuelve `false` y cero, y no se suscribe a nada: ni un
 * oyente, ni un render.
 */

import { useCallback, useSyncExternalStore } from 'react'
import { useMarketFeed } from '@/hooks/useMarketStore'

/** Una sola función, no una nueva por render: `subscribe` tiene que ser estable. */
const NO_SUBSCRIBE = () => () => {}

export function useBruteForce(): boolean {
  return useMarketFeed().applyMode === 'immediate'
}

export function useStoreVersion(): number {
  const feed = useMarketFeed()
  const store = feed.store
  const bruteForce = feed.applyMode === 'immediate'

  const subscribe = useCallback(
    (listener: () => void) => store.subscribeAnyChange(listener),
    [store],
  )

  const getSnapshot = useCallback(
    () => (bruteForce ? store.getVersion() : 0),
    [store, bruteForce],
  )

  return useSyncExternalStore(bruteForce ? subscribe : NO_SUBSCRIBE, getSnapshot)
}
