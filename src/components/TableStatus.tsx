/**
 * Lo que se ve cuando no hay tabla que ver. Fase 3.
 *
 * Existe por el criterio de «sin datos inventados en producción»: si Binance no
 * responde —y está bloqueado en varios países, incluido EE. UU., con la conexión
 * saliendo del navegador de quien abre el enlace— lo honesto es decirlo y
 * ofrecer el respaldo, no pintar un esqueleto animado que finge que algo está
 * cargando.
 *
 * Son tres situaciones distintas y conviene no confundirlas en pantalla: la foto
 * todavía no llegó; el filtro no deja pasar nada; la fuente no responde.
 */

export type TableStatusKind = 'loading' | 'empty' | 'offline'

export type TableStatusProps = {
  kind: TableStatusKind
  /** Qué se buscaba, para poder sugerir borrar el filtro en vez de solo avisar. */
  query?: string
  /** Reintentar a mano cuando la espera creciente ya se rindió. */
  onRetry?: () => void
}
