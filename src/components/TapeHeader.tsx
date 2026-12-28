/**
 * La cabecera: los nombres de columna y el orden.
 *
 * No se suscribe a nada. Cambia cuando una persona pulsa una columna, y eso
 * pasa unas pocas veces por minuto.
 *
 * Accesibilidad que no es opcional aquí: cada cabecera ordenable es un `button`
 * dentro de una celda con `aria-sort`, porque un lector de pantalla tiene que
 * poder decir por dónde está ordenada una tabla de 3.162 filas sin recorrerlas.
 */

import { COLUMNS, defaultDirection } from '@/components/columns'
import { cn } from '@/lib/utils'
import type { Sort } from '@/market/types'

export type TapeHeaderProps = {
  sort: Sort
  onSortChange: (sort: Sort) => void
}

export function TapeHeader({ sort, onSortChange }: TapeHeaderProps) {
  return (
    <div role="row" className="tape-row border-b border-zinc-800 bg-zinc-950 text-xs uppercase tracking-wide text-zinc-500">
      {COLUMNS.map((column) => {
        const active = column.sortable && sort.key === column.key
        return (
          <div
            key={column.label}
            role="columnheader"
            aria-sort={
              active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'
            }
            className={cn(
              'px-3 py-2',
              column.align === 'right' && 'text-right',
              column.hideOnSmall && 'hidden sm:block',
            )}
          >
            {column.sortable ? (
              <button
                type="button"
                className={cn(
                  'rounded-sm font-medium hover:text-zinc-300',
                  active && 'text-zinc-200',
                )}
                onClick={() =>
                  onSortChange({
                    key: column.key,
                    // Pulsar la columna ya activa da la vuelta al orden; pulsar
                    // otra empieza por el sentido que espera quien mira.
                    direction: active
                      ? sort.direction === 'asc'
                        ? 'desc'
                        : 'asc'
                      : defaultDirection(column.key),
                  })
                }
              >
                {column.label}
                <span aria-hidden className="ml-1 inline-block w-2 text-[0.65rem]">
                  {active ? (sort.direction === 'asc' ? '▲' : '▼') : ''}
                </span>
              </button>
            ) : (
              <span className="font-medium">{column.label}</span>
            )}
          </div>
        )
      })}
    </div>
  )
}
