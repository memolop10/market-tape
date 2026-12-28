/**
 * Las operaciones del símbolo abierto, para la cinta.
 *
 * Aquí hay dos trampas, y las dos se vieron en el navegador antes que en el
 * código:
 *
 * 1. **El almacén muta el array.** Añade con `push` y recorta con `splice`, así
 *    que su identidad no cambia nunca y `useSyncExternalStore` no vería nada: la
 *    cinta se quedaría quieta con operaciones llegando. Por eso la instantánea
 *    es **la última operación**, que sí es un objeto nuevo por mensaje; es el
 *    mismo truco que la celda, suscrita a un número y no a la cotización entera.
 * 2. **Un array que muta no se puede pintar como lista.** React reconcilia por
 *    clave contra lo que había, y si el contenido se mueve bajo sus pies lo que
 *    queda en el DOM deja de corresponderse con lo que hay. Por eso aquí se
 *    entrega una **copia**, congelada hasta la siguiente operación.
 *
 * La copia es de cincuenta referencias y solo para el símbolo abierto: se paga
 * donde hace falta —una ficha— y no en los 200 pares que reciben operaciones.
 */

import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useMarketStore } from '@/hooks/useMarketStore'
import type { SymbolId, Trade } from '@/market/types'

export type UseTrades = (symbol: SymbolId | null) => readonly Trade[]

/** Constante compartida: un `[]` nuevo por render sería una identidad nueva. */
const EMPTY: readonly Trade[] = Object.freeze([])

/** Sin símbolo no hay a qué suscribirse, y un `hook` no puede condicionarse. */
const NO_SUBSCRIBE = () => () => {}

export const useTrades: UseTrades = (symbol) => {
  const store = useMarketStore()

  const subscribe = useCallback(
    (listener: () => void) =>
      symbol === null ? () => {} : store.subscribeTrades(symbol, listener),
    [store, symbol],
  )

  const getSnapshot = useCallback(
    () => (symbol === null ? undefined : store.getTrades(symbol).at(-1)),
    [store, symbol],
  )

  const last = useSyncExternalStore(
    symbol === null ? NO_SUBSCRIBE : subscribe,
    getSnapshot,
  )

  // La copia se rehace cuando cambia la última operación, que es exactamente
  // cuando hay algo nuevo que pintar. `last` no se usa dentro: es la señal.
  return useMemo(
    () => (symbol === null ? EMPTY : store.getTrades(symbol).slice()),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `last` es la señal de cambio, no un valor que se lea
    [store, symbol, last],
  )
}
