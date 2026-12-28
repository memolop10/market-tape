/**
 * El transporte de Kraken: el respaldo.
 *
 * Cumple la misma interfaz que el de Binance, que es todo el sentido de que
 * `transport.ts` exista: el buffer, el almacén y la tabla no se enteran de que
 * han cambiado de fuente. Y reconecta igual, con la misma espera creciente.
 *
 * Donde sí se nota la diferencia es aquí dentro, y conviene que se note aquí y
 * en ningún otro sitio:
 *
 * - Kraken **no tiene un stream de todo el mercado**, así que `allTickers` se
 *   satisface pidiendo el catálogo por HTTP y suscribiéndose a los 622 pares
 *   contra USD de una sola vez. Binance solo abre el socket.
 * - La **foto inicial llega por el propio socket**, un mensaje de tipo
 *   `snapshot` por cada par. Eso resuelve gratis el agujero de la reconexión:
 *   al volver, Kraken manda una foto nueva sin que nadie la pida, mientras que
 *   con Binance hay que ir a buscarla por REST.
 * - No hay `@trade` ni profundidad aquí: como respaldo, el proyecto se conforma
 *   con que la tabla esté viva y diga la verdad.
 */

import { STREAM_URL } from '@/market/kraken/endpoints'
import { fetchKrakenSymbols, type FetchKrakenSymbols } from '@/market/kraken/pairs'
import { parseKrakenMessage } from '@/market/kraken/parse'
import { BACKOFF, nextDelay } from '@/market/reconnect'
import type { Transport } from '@/market/transport'
import type { ConnectionState, StreamEvent } from '@/market/types'

export type KrakenSocketOptions = {
  url?: string
  /** Inyectable para probar sin red. */
  fetchSymbols?: FetchKrakenSymbols
}

export type CreateKrakenTransport = (options?: KrakenSocketOptions) => Transport

export const createKrakenTransport: CreateKrakenTransport = (options) => {
  const url = options?.url ?? STREAM_URL
  const fetchSymbols = options?.fetchSymbols ?? fetchKrakenSymbols

  let socket: WebSocket | null = null
  let wantsAllTickers = false
  let subscribed = false
  let attempt = 0
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  /** El catálogo se pide una vez y se reutiliza: no cambia entre reintentos. */
  let catalogue: readonly string[] | null = null

  let state: ConnectionState = {
    phase: 'connecting',
    source: 'kraken',
    lastMessageAt: null,
    attempt: 0,
    retryAt: null,
  }

  const eventListeners = new Set<(event: StreamEvent) => void>()
  const stateListeners = new Set<(state: ConnectionState) => void>()

  function setState(patch: Partial<ConnectionState>) {
    state = { ...state, ...patch }
    for (const listener of stateListeners) listener(state)
  }

  async function subscribeAll(ws: WebSocket) {
    if (subscribed || !wantsAllTickers) return
    subscribed = true

    catalogue ??= await fetchSymbols()
    // Entre pedir el catálogo y recibirlo puede haberse cerrado el socket: en
    // `StrictMode` eso pasa en cada montaje doble.
    if (ws.readyState !== WebSocket.OPEN) return

    // Los 622 en un solo mensaje. Kraken los acepta de golpe —comprobado— y
    // mandarlos de uno en uno sería castigar la conexión sin motivo.
    ws.send(
      JSON.stringify({
        method: 'subscribe',
        params: { channel: 'ticker', symbol: catalogue },
      }),
    )
  }

  function scheduleRetry() {
    attempt++
    if (attempt > BACKOFF.maxAttempts) {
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

    if (attempt === 0) setState({ phase: 'connecting' })

    const ws = new WebSocket(url)
    socket = ws

    ws.onopen = () => {
      void subscribeAll(ws)
      attempt = 0
      setState({ phase: 'live', attempt: 0, retryAt: null })
    }

    ws.onmessage = (event) => {
      const moment = Date.now()
      if (moment - (state.lastMessageAt ?? 0) >= 1_000) {
        setState({ lastMessageAt: moment })
      }

      const parsed = parseKrakenMessage(event.data as string)
      if (!parsed) return
      for (const listener of eventListeners) listener(parsed)
    }

    ws.onclose = () => {
      socket = null
      // La suscripción se rehace al volver, y con ella llega una foto nueva.
      subscribed = false
      scheduleRetry()
    }
  }

  return {
    source: 'kraken',

    start() {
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
      subscribed = false
      attempt = 0
      if (!ws) return
      ws.onopen = null
      ws.onmessage = null
      ws.onclose = null
      ws.close()
    },

    setSubscriptions(next) {
      // Kraken es el respaldo: atiende la tabla y se desentiende del detalle.
      // Las suscripciones por fila abierta son de la fase 5 y solo con Binance.
      wantsAllTickers = next.allTickers
      if (socket && socket.readyState === WebSocket.OPEN) void subscribeAll(socket)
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
