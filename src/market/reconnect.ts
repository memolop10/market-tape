/**
 * La espera creciente entre reintentos.
 *
 * Compartida por las dos fuentes, y en su propio archivo porque es la única
 * parte de la reconexión que se puede probar con números en vez de con sockets
 * de mentira.
 *
 * El azar no es un adorno. Sin él, todos los navegadores que tengan la página
 * abierta cuando Binance se caiga reintentarán en el mismo milisegundo, y a
 * partir del tercer intento empezarán a fallar por el tope de 300 conexiones por
 * IP cada cinco minutos: una caída de dos segundos se convertiría en una de
 * cinco minutos, provocada por nosotros.
 */

export type BackoffOptions = {
  initialDelayMs: number
  maxDelayMs: number
  /** Cuánto se desvía cada espera, en tanto por uno. */
  jitter: number
  /** Cuándo se rinde y pasa a `offline` para que la interfaz lo diga. */
  maxAttempts: number
}

export const BACKOFF: BackoffOptions = {
  initialDelayMs: 1_000,
  maxDelayMs: 30_000,
  jitter: 0.25,
  // Ocho intentos con este tope son unos dos minutos de insistencia. Pasados,
  // callarse y decirlo es más honesto que seguir intentándolo en silencio
  // mientras la pestaña consume batería.
  maxAttempts: 8,
}

/**
 * Cuánto esperar antes del intento número `attempt`, contando desde 1.
 *
 * 1, 2, 4, 8, 16, 30, 30, 30 segundos, cada uno con un cuarto de desviación
 * arriba o abajo. El reloj y el azar entran por parámetro para que la prueba no
 * dependa de la suerte.
 */
export function nextDelay(
  attempt: number,
  options: BackoffOptions = BACKOFF,
  random: () => number = Math.random,
): number {
  const exponent = Math.max(0, attempt - 1)
  const base = Math.min(
    options.initialDelayMs * 2 ** exponent,
    options.maxDelayMs,
  )
  // `random()` da [0, 1); centrado en cero queda [-0.5, 0.5), así que la
  // desviación va de menos un cuarto a más un cuarto de la espera.
  const deviation = (random() - 0.5) * 2 * options.jitter
  return Math.round(base * (1 + deviation))
}
