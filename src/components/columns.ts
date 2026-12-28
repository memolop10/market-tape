/**
 * Las columnas, declaradas una vez.
 *
 * La cabecera y la fila tienen que coincidir celda a celda o la rejilla se
 * desalinea, y con alto de fila fijo una desalineación no se nota hasta que
 * alguien ordena por la columna equivocada. Declararlas aquí es lo que impide
 * que se separen.
 */

import type { QuoteField } from '@/components/QuoteCell'
import type { SortKey } from '@/market/types'

export type Column = {
  key: SortKey
  label: string
  align: 'left' | 'right'
  /** Qué campo pinta la celda. El símbolo no es un campo de la cotización. */
  field?: QuoteField
  /** Solo el precio parpadea: con todo parpadeando no se mira nada. */
  flash?: boolean
  /** Máximo, mínimo y spread se van en pantallas estrechas; el precio nunca. */
  hideOnSmall?: boolean
  /** Máximo y mínimo no ordenan: nadie busca «el par con el máximo más alto». */
  sortable: boolean
}

export const COLUMNS: readonly Column[] = [
  { key: 'symbol', label: 'Par', align: 'left', sortable: true },
  { key: 'last', label: 'Último', align: 'right', field: 'last', flash: true, sortable: true },
  {
    key: 'changePercent',
    label: '24 h',
    align: 'right',
    field: 'changePercent',
    sortable: true,
  },
  {
    key: 'last',
    label: 'Máximo',
    align: 'right',
    field: 'high',
    hideOnSmall: true,
    sortable: false,
  },
  {
    key: 'last',
    label: 'Mínimo',
    align: 'right',
    field: 'low',
    hideOnSmall: true,
    sortable: false,
  },
  {
    // Lo que llega por `@bookTicker`, que es la palanca del caudal: sin algo que
    // pintar, mil mensajes por segundo serían mil mensajes tirados.
    key: 'last',
    label: 'Spread',
    align: 'right',
    field: 'spread',
    hideOnSmall: true,
    sortable: false,
  },
  {
    key: 'quoteVolume',
    label: 'Volumen',
    align: 'right',
    field: 'quoteVolume',
    sortable: true,
  },
]

/**
 * Hacia dónde ordena una columna la primera vez que se pulsa.
 *
 * El símbolo, de la A a la Z; todo lo demás, de mayor a menor. Es lo que espera
 * quien mira una cinta de mercado: el volumen más alto arriba, no el más bajo.
 */
export function defaultDirection(key: SortKey): 'asc' | 'desc' {
  return key === 'symbol' ? 'asc' : 'desc'
}
