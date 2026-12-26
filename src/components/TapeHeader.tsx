/**
 * La cabecera: los nombres de columna y el orden. Fase 2.
 *
 * No se suscribe a nada. Cambia cuando una persona pulsa una columna, y eso
 * pasa unas pocas veces por minuto.
 *
 * Accesibilidad que no es opcional aquí: cada cabecera ordenable es un `button`
 * dentro del `th`, con `aria-sort` en el `th` —`ascending`, `descending` o
 * `none`—, porque un lector de pantalla tiene que poder decir por dónde está
 * ordenada una tabla de cuatro mil filas sin recorrerlas.
 */

import type { Sort, SortKey } from '@/market/types'

export type Column = {
  key: SortKey
  label: string
  /** Los números van a la derecha: así se comparan las magnitudes de un vistazo. */
  align: 'left' | 'right'
  /** Ancho fijo en la rejilla; el alto fijo ya lo pone `ROW_HEIGHT`. */
  width: string
}

export type TapeHeaderProps = {
  sort: Sort
  onSortChange: (sort: Sort) => void
}
