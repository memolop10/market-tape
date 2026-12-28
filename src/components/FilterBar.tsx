/**
 * El filtro y el selector de moneda de cotización.
 *
 * El filtro vive en `useState` —lo mueve una persona— y se empuja al almacén,
 * que es quien reconstruye el índice. Eso tiene una consecuencia que hay que
 * respetar: `setFilter` reconstruye el índice **en el momento**, sin esperar al
 * próximo precio. Con el mercado quieto un sábado, escribir aquí responde igual
 * que con el mercado movido.
 *
 * Sin rebote. El rebote existe para no pegarle a un servidor; aquí filtrar es
 * recorrer un array en memoria, y meter 150 ms entre la tecla y la tabla
 * empeoraría justo la métrica que el proyecto presume.
 */

import { QUOTE_ASSETS } from '@/config'
import type { Filter } from '@/market/types'

export type FilterBarProps = {
  filter: Filter
  onFilterChange: (filter: Filter) => void
  /** Cuántas filas pasan el filtro, para decirlo junto al campo. */
  visibleCount: number
}

export function FilterBar({ filter, onFilterChange, visibleCount }: FilterBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex min-w-48 flex-1 items-center gap-2 rounded-md border border-zinc-800 bg-zinc-900/60 px-3 py-1.5">
        <label htmlFor="filtro" className="sr-only">
          Filtrar pares
        </label>
        <input
          id="filtro"
          type="search"
          value={filter.query}
          placeholder="BTC, SOL…"
          autoComplete="off"
          spellCheck={false}
          className="w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
          onChange={(event) =>
            onFilterChange({ ...filter, query: event.target.value })
          }
        />
      </div>

      <div className="flex items-center gap-2">
        <label htmlFor="moneda" className="text-xs text-zinc-500">
          Contra
        </label>
        <select
          id="moneda"
          value={filter.quoteAsset ?? ''}
          className="rounded-md border border-zinc-800 bg-zinc-900/60 px-2 py-1.5 text-sm text-zinc-200"
          onChange={(event) =>
            onFilterChange({ ...filter, quoteAsset: event.target.value || null })
          }
        >
          {QUOTE_ASSETS.map((asset) => (
            <option key={asset} value={asset}>
              {asset}
            </option>
          ))}
          {/* «Todas» compara volúmenes en monedas distintas, así que ordena mal a
              propósito. Se deja porque esconder datos sería peor, y el aviso va
              debajo de la tabla. */}
          <option value="">Todas</option>
        </select>
      </div>

      <output
        htmlFor="filtro moneda"
        aria-live="polite"
        className="text-xs tabular-nums text-zinc-500"
      >
        {visibleCount} pares
      </output>
    </div>
  )
}
