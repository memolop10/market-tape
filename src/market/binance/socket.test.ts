/**
 * La reconexión, probada con un socket de mentira y el reloj parado.
 *
 * Esperar reintentos de verdad haría que esta prueba tardara dos minutos y
 * fallara en la CI una vez de cada veinte. Con tiempo falso se comprueba lo
 * único que importa: cuánto espera, cuántas veces insiste, y qué deja contado
 * cuando se rinde.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createBinanceTransport } from '@/market/binance/socket'
import { BACKOFF } from '@/market/reconnect'

class FakeSocket {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSED = 3
  static abiertos: FakeSocket[] = []

  readyState: number = FakeSocket.CONNECTING
  enviados: string[] = []
  onopen: (() => void) | null = null
  onmessage: ((event: { data: string }) => void) | null = null
  onclose: (() => void) | null = null

  readonly url: string

  // Asignación explícita y no una propiedad de parámetro: el proyecto compila
  // con `erasableSyntaxOnly`, que prohíbe la sintaxis de TypeScript que no se
  // puede borrar dejando JavaScript válido.
  constructor(url: string) {
    this.url = url
    FakeSocket.abiertos.push(this)
  }

  send(data: string) {
    this.enviados.push(data)
  }

  close() {
    this.readyState = FakeSocket.CLOSED
  }

  /** Lo que haría el servidor al aceptar la conexión. */
  abrir() {
    this.readyState = FakeSocket.OPEN
    this.onopen?.()
  }

  /** Lo que haría la red al cortarse. */
  caer() {
    this.readyState = FakeSocket.CLOSED
    this.onclose?.()
  }
}

const ultimo = () => FakeSocket.abiertos.at(-1)!

beforeEach(() => {
  FakeSocket.abiertos = []
  vi.stubGlobal('WebSocket', FakeSocket)
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('la reconexión del transporte', () => {
  it('no se rinde a la primera: programa un reintento con cuenta atrás', () => {
    const transport = createBinanceTransport()
    transport.start()
    ultimo().abrir()

    ultimo().caer()

    const state = transport.getState()
    expect(state.phase).toBe('reconnecting')
    expect(state.attempt).toBe(1)
    // La cuenta atrás no es decoración: sin ella, dieciséis segundos de espera
    // parecen un cuelgue.
    expect(state.retryAt).toBeGreaterThan(Date.now())
  })

  it('vuelve a conectar cuando pasa la espera', () => {
    const transport = createBinanceTransport()
    transport.start()
    ultimo().abrir()
    expect(FakeSocket.abiertos).toHaveLength(1)

    ultimo().caer()
    vi.advanceTimersByTime(2_000)

    expect(FakeSocket.abiertos).toHaveLength(2)
  })

  it('espera más en cada intento', () => {
    const transport = createBinanceTransport()
    transport.start()
    ultimo().abrir()

    const esperas: number[] = []
    for (let i = 0; i < 4; i++) {
      const antes = Date.now()
      ultimo().caer()
      esperas.push((transport.getState().retryAt ?? antes) - antes)
      vi.advanceTimersByTime(60_000)
    }

    expect(esperas[1]).toBeGreaterThan(esperas[0])
    expect(esperas[3]).toBeGreaterThan(esperas[1])
  })

  // Insistir para siempre gastaría batería y haría creer que lo de la pantalla
  // es de ahora. Rendirse y decirlo es más honesto.
  it('se rinde tras agotar los intentos y lo dice', () => {
    const transport = createBinanceTransport()
    transport.start()
    ultimo().abrir()

    for (let i = 0; i < BACKOFF.maxAttempts + 1; i++) {
      ultimo().caer()
      vi.advanceTimersByTime(60_000)
    }

    const state = transport.getState()
    expect(state.phase).toBe('offline')
    expect(state.retryAt).toBeNull()

    // Y deja de abrir sockets de verdad.
    const abiertos = FakeSocket.abiertos.length
    vi.advanceTimersByTime(300_000)
    expect(FakeSocket.abiertos).toHaveLength(abiertos)
  })

  // Binance no recuerda nada de lo que se pidió antes de la caída.
  it('rehace las suscripciones al volver', () => {
    const transport = createBinanceTransport()
    transport.start()
    ultimo().abrir()
    transport.setSubscriptions({
      allTickers: true,
      trades: ['BTCUSDT'],
      book: [],
      depth: [],
    })
    expect(ultimo().enviados).toHaveLength(1)

    ultimo().caer()
    vi.advanceTimersByTime(2_000)
    ultimo().abrir()

    const pedido = JSON.parse(ultimo().enviados[0]) as {
      method: string
      params: string[]
    }
    expect(pedido.method).toBe('SUBSCRIBE')
    expect(pedido.params).toContain('!miniTicker@arr')
    expect(pedido.params).toContain('btcusdt@trade')
  })

  it('vuelve a contar desde cero cuando la conexión se restablece', () => {
    const transport = createBinanceTransport()
    transport.start()
    ultimo().abrir()

    ultimo().caer()
    vi.advanceTimersByTime(2_000)
    ultimo().abrir()

    expect(transport.getState()).toMatchObject({ phase: 'live', attempt: 0, retryAt: null })
  })

  // El desmontaje de React no puede parecer una caída de red.
  it('parar no reconecta ni deja temporizadores sueltos', () => {
    const transport = createBinanceTransport()
    transport.start()
    ultimo().abrir()

    transport.stop()
    vi.advanceTimersByTime(300_000)

    expect(FakeSocket.abiertos).toHaveLength(1)
    expect(transport.getState().phase).not.toBe('reconnecting')
  })

  it('no abre un segundo socket mientras espera para reintentar', () => {
    const transport = createBinanceTransport()
    transport.start()
    ultimo().abrir()
    ultimo().caer()

    // `StrictMode` monta dos veces: el segundo `start` no puede adelantarse al
    // reintento ya programado.
    transport.start()

    expect(FakeSocket.abiertos).toHaveLength(1)
  })
})
