/**
 * El transporte de Binance. Pendiente de la fase 1 —conexión y suscripción— y
 * de la fase 3 —reconexión y resync—.
 *
 * Lo que esta pieza tiene que resolver y casi nadie resuelve: reconectar es lo
 * fácil; lo difícil es que durante la caída el mercado siguió moviéndose, así
 * que al volver hace falta una foto REST antes de reanudar el stream, y la
 * interfaz tiene que decir mientras tanto si lo que se ve está vivo.
 */

import type { Transport } from '@/market/transport'
import type { FetchSnapshot } from '@/market/binance/snapshot'

/**
 * La espera creciente: 1, 2, 4, 8 segundos, con algo de azar.
 *
 * El azar no es un adorno. Sin él, todos los navegadores abiertos reintentan en
 * el mismo milisegundo después de un corte de Binance y el tercer intento falla
 * por el tope de conexiones por IP, no por la caída.
 */
export const BACKOFF = {
  initialDelayMs: 1_000,
  maxDelayMs: 30_000,
  /** Cuánto se desvía cada espera, en tanto por uno. */
  jitter: 0.25,
  /** Cuándo se rinde y pasa a `offline` para que la interfaz lo diga. */
  maxAttempts: 8,
} as const

/**
 * Pasados estos milisegundos sin un solo mensaje, el dato deja de ser «vivo».
 *
 * `!miniTicker@arr` llega una vez por segundo incluso con el mercado quieto, así
 * que tres segundos de silencio ya son una anomalía y no una pausa.
 */
export const STALE_AFTER_MS = 3_000

export type BinanceSocketOptions = {
  /** Inyectada para poder probar el resync sin red. */
  fetchSnapshot: FetchSnapshot
  /** Sobrescribible en pruebas; por defecto, `STREAM_URL`. */
  url?: string
}

export type CreateBinanceTransport = (options: BinanceSocketOptions) => Transport
