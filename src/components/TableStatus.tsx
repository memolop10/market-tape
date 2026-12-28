/**
 * Lo que se ve cuando no hay tabla que ver.
 *
 * Existe por el criterio de «sin datos inventados»: si Binance no responde —y
 * está bloqueado en varios países, con la conexión saliendo del navegador de
 * quien abre el enlace— lo honesto es decirlo, no pintar un esqueleto animado
 * que finge que algo está cargando.
 *
 * Son tres situaciones distintas y conviene no confundirlas en pantalla: la foto
 * todavía no llegó; el filtro no deja pasar nada; la fuente no responde.
 */

export type TableStatusKind = 'loading' | 'empty' | 'offline'

export type TableStatusProps = {
  kind: TableStatusKind
  /** Qué se buscaba, para poder sugerir borrar el filtro en vez de solo avisar. */
  query?: string
}

export function TableStatus({ kind, query }: TableStatusProps) {
  if (kind === 'loading') {
    return <Mensaje>Pidiendo la foto del mercado…</Mensaje>
  }

  if (kind === 'empty') {
    return (
      <Mensaje>
        {query
          ? `Ningún par contiene «${query}».`
          : 'Ningún par pasa el filtro.'}
      </Mensaje>
    )
  }

  return (
    <Mensaje>
      <span className="text-rose-300">Sin conexión con Binance.</span>
      <br />
      Puede estar bloqueado desde tu país. El respaldo de Kraken llega en la
      fase 3.
    </Mensaje>
  )
}

function Mensaje({ children }: { children: React.ReactNode }) {
  return (
    <p
      // El cambio se anuncia: enterarse de que no hay datos no puede depender de
      // mirar el centro de la pantalla.
      aria-live="polite"
      className="px-4 py-16 text-center text-sm text-zinc-500"
    >
      {children}
    </p>
  )
}
