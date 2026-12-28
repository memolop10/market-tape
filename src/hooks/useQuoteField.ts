/**
 * La suscripción de una celda a un campo. Es el corazón del proyecto.
 *
 * Tres líneas de `useSyncExternalStore` y tres condiciones que no se pueden
 * romper:
 *
 * 1. `subscribe` tiene que ser estable entre renders; si cambia de identidad,
 *    React se da de baja y se vuelve a suscribir en cada render, que es más caro
 *    que el render que se intentaba evitar.
 * 2. `getSnapshot` devuelve **un número**, nunca un objeto. Los números se
 *    comparan por valor, así que cuando llega un precio de BTCUSDT la celda del
 *    volumen de BTCUSDT se entera, compara, ve que su número no cambió y no
 *    renderiza. Un objeto nuevo en cada llamada sería el bucle que React
 *    denuncia con «getSnapshot should be cached».
 * 3. Nada de `useEffect`. El precio no es un efecto secundario.
 *
 * Devuelve `undefined` mientras no haya cotización de ese símbolo: la foto REST
 * puede no haber llegado, y pintar un cero sería inventarse un dato.
 */

import { useCallback, useSyncExternalStore } from 'react'
import { useMarketStore } from '@/hooks/useMarketStore'
import { changePercent, spreadBps } from '@/market/sort'
import type { QuoteField } from '@/components/QuoteCell'
import type { SymbolId } from '@/market/types'

export function useQuoteField(
  symbol: SymbolId,
  field: QuoteField,
): number | undefined {
  const store = useMarketStore()

  const subscribe = useCallback(
    (listener: () => void) => store.subscribeQuote(symbol, listener),
    [store, symbol],
  )

  const getSnapshot = useCallback(() => {
    const quote = store.getQuote(symbol)
    if (!quote) return undefined
    // Ni la variación ni el spread se guardan: se derivan. Salen aquí, en una
    // celda, y no en el camino caliente.
    if (field === 'changePercent') return changePercent(quote)
    if (field === 'spread') return spreadBps(quote)
    return quote[field]
  }, [store, symbol, field])

  return useSyncExternalStore(subscribe, getSnapshot)
}

export type PriceDirection = 'up' | 'down' | 'flat'

/**
 * Hacia dónde se movió el último precio, para el color y el parpadeo.
 *
 * Devuelve una cadena y no los dos números: también es un primitivo, así que la
 * celda solo renderiza cuando la dirección cambia de verdad. Devolver
 * `{ last, previous }` habría sido un objeto nuevo en cada llamada.
 */
export function usePriceDirection(symbol: SymbolId): PriceDirection {
  const store = useMarketStore()

  const subscribe = useCallback(
    (listener: () => void) => store.subscribeQuote(symbol, listener),
    [store, symbol],
  )

  const getSnapshot = useCallback((): PriceDirection => {
    const quote = store.getQuote(symbol)
    if (!quote) return 'flat'
    if (quote.last > quote.previous) return 'up'
    if (quote.last < quote.previous) return 'down'
    return 'flat'
  }, [store, symbol])

  return useSyncExternalStore(subscribe, getSnapshot)
}
