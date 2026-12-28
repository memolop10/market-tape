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
  /**
   * Reintentar a mano cuando la espera creciente ya se rindió.
   *
   * Hace falta porque los reintentos automáticos se agotan a propósito: ocho
   * intentos son dos minutos, y seguir insistiendo en silencio gastaría batería
   * y haría creer que lo que se ve es de ahora. Pasado ese punto, la decisión de
   * volver a intentarlo es de quien mira.
   */
  onRetry?: () => void
}

export function TableStatus({ kind, query, onRetry }: TableStatusProps) {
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
      <span className="text-rose-300">Sin conexión con el mercado.</span>
      <br />
      Se intentó con Binance y con Kraken. Puede ser tu red, o que las dos estén
      caídas a la vez.
      {onRetry && (
        <>
          <br />
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 rounded-md border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-800"
          >
            Reintentar
          </button>
        </>
      )}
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
