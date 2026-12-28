/**
 * El libro del símbolo abierto.
 *
 * Vive en el feed y no en el almacén a propósito: el almacén es el de los
 * precios de la tabla —una clave por símbolo, miles de suscriptores— y el libro
 * es de uno solo, el que está abierto, con su foto REST y su control de
 * secuencia. Mezclarlos habría metido el ciclo de vida de una ficha dentro de la
 * pieza que el proyecto más cuida.
 *
 * Lo que llega aquí ya viene cocinado: el feed publica un objeto nuevo **una vez
 * por cuadro**, no por mensaje, así que esta suscripción no puede provocar más
 * de sesenta renders por segundo de una escalera de doce filas, pase lo que pase
 * con el caudal. Y en pausa no publica nada, porque aplicar la profundidad es
 * parte del vaciado.
 */

import { useCallback, useSyncExternalStore } from 'react'
import { useMarketFeed } from '@/hooks/useMarketStore'
import type { OrderBook } from '@/market/types'

export function useOrderBook(): OrderBook | null {
  const feed = useMarketFeed()

  const subscribe = useCallback(
    (listener: () => void) => feed.subscribeBook(listener),
    [feed],
  )

  const getSnapshot = useCallback(() => feed.getBook(), [feed])

  return useSyncExternalStore(subscribe, getSnapshot)
}
