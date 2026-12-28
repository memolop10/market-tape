/**
 * El transporte de Binance: abrir el socket y pedir lo que interesa.
 *
 * Lo que **no** hace todavía, a propósito: reconectar. Esa es la fase 3, y va
 * junto con el resync por REST que tapa el hueco de la caída. Meterla aquí
 * ahora dejaría las dos cosas a medias y ninguna de las dos probable. Mientras
 * tanto, si el socket se cae, el estado pasa a `offline` y la interfaz lo dice:
 * un tablero congelado que avisa de que está congelado es honesto; uno que
 * finge que sigue vivo, no.
 *
 * Tampoco pide la foto ni sabe que existe. Solo mueve bytes: quien decide
 * cuándo hace falta una foto es el feed, que es quien se entera de que la
 * conexión volvió.
 */

import {
  ALL_MINI_TICKERS,
  STREAM_URL,
  depthStream,
  tradeStream,
} from '@/market/binance/endpoints'
import { parseMessage } from '@/market/binance/parse'
import type { Subscriptions, Transport } from '@/market/transport'
import type { ConnectionState, StreamEvent } from '@/market/types'

/**
 * La espera creciente: 1, 2, 4, 8 segundos, con algo de azar.
 *
 * Todavía no se usa —la reconexión es de la fase 3—, pero los números viven aquí
 * desde ya porque el azar no es un adorno: sin él, todos los navegadores
 * abiertos reintentan en el mismo milisegundo después de un corte de Binance y
 * el tercer intento falla por el tope de conexiones por IP, no por la caída.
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
  /** Sobrescribible en pruebas; por defecto, `STREAM_URL`. */
  url?: string
}

export type CreateBinanceTransport = (
  options?: BinanceSocketOptions,
) => Transport

const NO_SUBSCRIPTIONS: Subscriptions = {
  allTickers: false,
  trades: [],
  depth: [],
}

function streamNames(subscriptions: Subscriptions): Set<string> {
  const names = new Set<string>()
  if (subscriptions.allTickers) names.add(ALL_MINI_TICKERS)
  for (const symbol of subscriptions.trades) names.add(tradeStream(symbol))
  for (const symbol of subscriptions.depth) names.add(depthStream(symbol))
  return names
}

export const createBinanceTransport: CreateBinanceTransport = (options) => {
  const url = options?.url ?? STREAM_URL

  let socket: WebSocket | null = null
  let desired: Subscriptions = NO_SUBSCRIPTIONS
  let active = new Set<string>()
  let requestId = 1

  let state: ConnectionState = {
    phase: 'connecting',
    source: 'binance',
    lastMessageAt: null,
    attempt: 0,
    retryAt: null,
  }

  const eventListeners = new Set<(event: StreamEvent) => void>()
  const stateListeners = new Set<(state: ConnectionState) => void>()

  function setState(patch: Partial<ConnectionState>) {
    // Objeto nuevo y no mutación: quien lo lee con `useSyncExternalStore`
    // compara por identidad, igual que las cotizaciones.
    state = { ...state, ...patch }
    for (const listener of stateListeners) listener(state)
  }

  /**
   * Manda la diferencia entre lo que hay y lo que se quiere, en dos mensajes
   * como mucho.
   *
   * Un `SUBSCRIBE` por símbolo sería lo natural de escribir y la forma más
   * rápida de que Binance eche al cliente: el tope son cinco mensajes entrantes
   * por segundo, y abrir cinco fichas seguidas ya lo rozaría.
   */
  function syncSubscriptions() {
    if (!socket || socket.readyState !== WebSocket.OPEN) return

    const wanted = streamNames(desired)
    const toAdd: string[] = []
    const toRemove: string[] = []

    for (const name of wanted) if (!active.has(name)) toAdd.push(name)
    for (const name of active) if (!wanted.has(name)) toRemove.push(name)

    if (toAdd.length > 0) {
      socket.send(
        JSON.stringify({ method: 'SUBSCRIBE', params: toAdd, id: requestId++ }),
      )
    }
    if (toRemove.length > 0) {
      socket.send(
        JSON.stringify({ method: 'UNSUBSCRIBE', params: toRemove, id: requestId++ }),
      )
    }

    active = wanted
  }

  return {
    source: 'binance',

    start() {
      // Idempotente porque `StrictMode` monta dos veces en desarrollo: sin esto
      // serían dos sockets, dos juegos de suscripciones y un caudal duplicado
      // que además falsearía las mediciones.
      if (socket) return

      setState({ phase: 'connecting' })
      const ws = new WebSocket(url)
      socket = ws

      ws.onopen = () => {
        active = new Set()
        syncSubscriptions()
        setState({ phase: 'live', attempt: 0 })
      }

      ws.onmessage = (event) => {
        const parsed = parseMessage(event.data as string)
        if (!parsed) return

        // La hora del último mensaje se refresca como mucho una vez por
        // segundo, aunque lleguen cientos. Cada refresco sustituye el objeto de
        // estado, y quien lo escucha compara por identidad: hacerlo por mensaje
        // sería avisar a la insignia de conexión trescientas veces por segundo
        // para enseñar el mismo punto verde.
        const moment = Date.now()
        if (moment - (state.lastMessageAt ?? 0) >= 1_000) {
          setState({ lastMessageAt: moment })
        }

        if (parsed.type === 'control') return
        for (const listener of eventListeners) listener(parsed)
      }

      ws.onclose = () => {
        socket = null
        active = new Set()
        // Fase 3: aquí entra la espera creciente. Hasta entonces se dice la
        // verdad y se para.
        setState({ phase: 'offline' })
      }
    },

    stop() {
      const ws = socket
      socket = null
      active = new Set()
      if (!ws) return
      // Se quitan los manejadores antes de cerrar para que el `onclose` del
      // desmontaje no anuncie una caída que no ha pasado.
      ws.onopen = null
      ws.onmessage = null
      ws.onclose = null
      ws.close()
    },

    setSubscriptions(next) {
      desired = next
      syncSubscriptions()
    },

    onEvent(listener) {
      eventListeners.add(listener)
      return () => {
        eventListeners.delete(listener)
      }
    },

    onStateChange(listener) {
      stateListeners.add(listener)
      return () => {
        stateListeners.delete(listener)
      }
    },

    getState() {
      return state
    },
  }
}
