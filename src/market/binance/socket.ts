/**
 * El transporte de Binance: abrir el socket, pedir lo que interesa y levantarse
 * cuando se cae.
 *
 * Reconectar es la parte fácil de una caída. La difícil es que mientras estuvo
 * caída **el mercado siguió moviéndose**, así que volver a conectar deja la
 * tabla con precios de hace un minuto y el punto verde encendido. Esa mitad no
 * se resuelve aquí: el transporte avisa de que volvió —pasa de `reconnecting` a
 * `live`— y es el feed quien pide la foto otra vez. Aquí abajo solo se mueven
 * bytes.
 */

import {
  ALL_MINI_TICKERS,
  STREAM_URL,
  bookTickerStream,
  depthStream,
  tradeStream,
} from '@/market/binance/endpoints'
import { parseMessage } from '@/market/binance/parse'
import { BACKOFF, nextDelay } from '@/market/reconnect'
import type { Subscriptions, Transport } from '@/market/transport'
import type { ConnectionState, StreamEvent } from '@/market/types'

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
  book: [],
  depth: [],
}

function streamNames(subscriptions: Subscriptions): Set<string> {
  const names = new Set<string>()
  if (subscriptions.allTickers) names.add(ALL_MINI_TICKERS)
  for (const symbol of subscriptions.trades) names.add(tradeStream(symbol))
  for (const symbol of subscriptions.book) names.add(bookTickerStream(symbol))
  for (const symbol of subscriptions.depth) names.add(depthStream(symbol))
  return names
}

export const createBinanceTransport: CreateBinanceTransport = (options) => {
  const url = options?.url ?? STREAM_URL

  let socket: WebSocket | null = null
  let desired: Subscriptions = NO_SUBSCRIPTIONS
  let active = new Set<string>()
  let requestId = 1
  let attempt = 0
  let retryTimer: ReturnType<typeof setTimeout> | null = null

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

  function scheduleRetry() {
    attempt++
    if (attempt > BACKOFF.maxAttempts) {
      // Rendirse y decirlo. Seguir intentándolo en silencio gasta batería y deja
      // a quien mira creyendo que el dato de la pantalla es de ahora.
      setState({ phase: 'offline', attempt, retryAt: null })
      return
    }

    const delay = nextDelay(attempt)
    setState({ phase: 'reconnecting', attempt, retryAt: Date.now() + delay })
    retryTimer = setTimeout(connect, delay)
  }

  function connect() {
    retryTimer = null
    if (socket) return

    // Al reintentar no se dice «conectando» sino que se mantiene
    // «reconectando»: son dos situaciones distintas para quien mira, porque en
    // la segunda lo que hay en pantalla son precios viejos.
    if (attempt === 0) setState({ phase: 'connecting' })

    const ws = new WebSocket(url)
    socket = ws

    ws.onopen = () => {
      // Las suscripciones se rehacen enteras: tras una caída, Binance no
      // recuerda nada de lo que se pidió antes.
      active = new Set()
      syncSubscriptions()
      attempt = 0
      setState({ phase: 'live', attempt: 0, retryAt: null })
    }

    ws.onmessage = (event) => {
      const parsed = parseMessage(event.data as string)
      if (!parsed) return

      // La hora del último mensaje se refresca como mucho una vez por segundo,
      // aunque lleguen cientos. Cada refresco sustituye el objeto de estado, y
      // quien lo escucha compara por identidad: hacerlo por mensaje sería avisar
      // a la insignia trescientas veces por segundo para enseñar el mismo punto
      // verde.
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
      scheduleRetry()
    }
  }

  return {
    source: 'binance',

    start() {
      // Idempotente porque `StrictMode` monta dos veces en desarrollo: sin esto
      // serían dos sockets, dos juegos de suscripciones y un caudal duplicado
      // que además falsearía las mediciones.
      if (socket || retryTimer !== null) return
      attempt = 0
      connect()
    },

    stop() {
      if (retryTimer !== null) {
        clearTimeout(retryTimer)
        retryTimer = null
      }
      const ws = socket
      socket = null
      active = new Set()
      attempt = 0
      if (!ws) return
      // Se quitan los manejadores antes de cerrar para que el `onclose` del
      // desmontaje no anuncie una caída que no ha pasado ni arranque una
      // reconexión que nadie pidió.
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
