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

import { useCallback, useState } from 'react'
import { ConnectionBadge } from '@/components/ConnectionBadge'
import { FilterBar } from '@/components/FilterBar'
import { PauseButton } from '@/components/PauseButton'
import { StatsPanel } from '@/components/StatsPanel'
import { SymbolDetail } from '@/components/SymbolDetail'
import { TableStatus } from '@/components/TableStatus'
import { TapeTable } from '@/components/TapeTable'
import { useConnectionState } from '@/hooks/useConnectionState'
import { useMarketFeed, useMarketStore } from '@/hooks/useMarketStore'
import { useVisibleIndex } from '@/hooks/useVisibleIndex'
import type { Filter, Sort, SymbolId } from '@/market/types'

export function TapeScreen() {
  const store = useMarketStore()
  const feed = useMarketFeed()
  const connection = useConnectionState()
  const index = useVisibleIndex()

  const [filter, setFilter] = useState<Filter>(() => store.getFilter())
  const [sort, setSort] = useState<Sort>(() => store.getSort())

  // Qué fila está abierta. Estado de interfaz puro: lo mueve una persona, y la
  // ficha que cuelga de él pide su historia una vez y no vuelve a enterarse de
  // los precios.
  const [selected, setSelected] = useState<SymbolId | null>(null)

  // Estables las dos: bajan hasta `TapeRow`, que está memoizada, y una función
  // nueva por render le rompería el `memo` a las 29 filas pintadas.
  const open = useCallback((symbol: SymbolId) => setSelected(symbol), [])
  const close = useCallback(() => setSelected(null), [])

  // Si el feed cae al respaldo, el universo cambia entero: Kraken cotiza
  // contra USD y Binance contra USDT. El almacén ya lo sabe —lo pone el feed al
  // activar la fuente—; esto es solo para que el selector no enseñe «USDT»
  // mientras la tabla trae pares contra dólar.
  //
  // Ajustado durante el render y no en un efecto: un efecto pintaría un cuadro
  // con el selector mintiendo antes de corregirse, y React ya tiene esta forma
  // para «este estado se queda obsoleto cuando cambia aquello».
  const [knownSource, setKnownSource] = useState(connection.source)
  if (knownSource !== connection.source) {
    setKnownSource(connection.source)
    setFilter(store.getFilter())
  }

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
          {/* La fuente se nombra, no se presupone: si el respaldo entró
              porque Binance está bloqueado desde aquí, decir «Binance» sería la
              clase de mentira pequeña que el resto del proyecto evita. */}
          <p className="max-w-xl text-sm text-zinc-500">
            Todos los pares de {connection.source === 'kraken' ? 'Kraken' : 'Binance'} en
            vivo, sin backend: unos mil quinientos mensajes por segundo entrando
            en una tabla que no se traba. Filtra, ordena por cualquier columna,
            recórrela con las flechas y abre un par para ver cómo se movió en la
            última hora. La pausa congela la cinta para poder leer una fila.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ConnectionBadge />
          <PauseButton />
        </div>
      </header>

      <div className="mb-3">
        <FilterBar
          filter={filter}
          onFilterChange={changeFilter}
          visibleCount={index.length}
        />
      </div>

      {selected && <SymbolDetail symbol={selected} onClose={close} />}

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
            onRetry={() => void feed.retry()}
          />
        ) : (
          <TapeTable
            sort={sort}
            onSortChange={changeSort}
            onSelect={open}
            selected={selected}
          />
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
          Las flechas recorren la tabla; Inicio y Fin van a los extremos; Entrar
          abre la ficha del par y Escape la cierra. La pausa congela los precios
          sin cerrar la conexión: al reanudar entra de una vez todo lo que se
          movió. La cinta de operaciones y la profundidad llegan en la fase 5.
        </p>
      </footer>
    </main>
  )
}
