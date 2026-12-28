/**
 * La pantalla, por dentro del proveedor.
 *
 * Aquí vive el estado de interfaz —filtro y orden— porque lo mueve una persona
 * unas pocas veces por minuto. No se suscribe a ningún precio: si este
 * componente renderizara porque llegó una cotización, el proyecto habría dejado
 * de cumplir lo que afirma.
 *
 * El filtro está duplicado a propósito: aquí se guarda lo que la persona
 * escribió y en el almacén lo que se compara, ya en mayúsculas y sin espacios.
 * Si el campo enseñara el valor normalizado, escribir «btc» daría un salto a
 * «BTC» bajo el cursor.
 */

import { useState } from 'react'
import { ConnectionBadge } from '@/components/ConnectionBadge'
import { FilterBar } from '@/components/FilterBar'
import { StatsPanel } from '@/components/StatsPanel'
import { TableStatus } from '@/components/TableStatus'
import { TapeTable } from '@/components/TapeTable'
import { useConnectionState } from '@/hooks/useConnectionState'
import { useMarketStore } from '@/hooks/useMarketStore'
import { useVisibleIndex } from '@/hooks/useVisibleIndex'
import type { Filter, Sort } from '@/market/types'

export function TapeScreen() {
  const store = useMarketStore()
  const connection = useConnectionState()
  const index = useVisibleIndex()

  const [filter, setFilter] = useState<Filter>(() => store.getFilter())
  const [sort, setSort] = useState<Sort>(() => store.getSort())

  function changeFilter(next: Filter) {
    setFilter(next)
    store.setFilter(next)
  }

  function changeSort(next: Sort) {
    setSort(next)
    store.setSort(next)
  }

  const empty = index.length === 0

  return (
    <main className="mx-auto min-h-dvh max-w-5xl px-4 py-8 text-zinc-100">
      <header className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Market Tape</h1>
          <p className="text-sm text-zinc-500">
            Precios en vivo de Binance, sin backend.
          </p>
        </div>
        <ConnectionBadge />
      </header>

      <div className="mb-3">
        <FilterBar
          filter={filter}
          onFilterChange={changeFilter}
          visibleCount={index.length}
        />
      </div>

      <div className="overflow-hidden rounded-lg border border-zinc-800">
        {empty ? (
          <TableStatus
            kind={
              connection.phase === 'offline'
                ? 'offline'
                : filter.query
                  ? 'empty'
                  : 'loading'
            }
            query={filter.query}
          />
        ) : (
          <TapeTable sort={sort} onSortChange={changeSort} />
        )}
      </div>

      <footer className="mt-5 space-y-3 border-t border-zinc-800 pt-4">
        <StatsPanel />
        {filter.quoteAsset === null && (
          <p className="text-xs text-amber-300/80">
            Con todas las monedas, el volumen no se puede comparar: está en la
            moneda de cada par, así que un volumen en rupias ordena por encima de
            uno en dólares.
          </p>
        )}
        <p className="text-xs text-zinc-600">
          Las flechas recorren la tabla; Inicio y Fin van a los extremos. La ficha
          del instrumento llega en la fase 5; la reconexión, en la 3.
        </p>
      </footer>
    </main>
  )
}
