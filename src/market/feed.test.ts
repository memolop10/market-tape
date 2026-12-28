/**
 * La prueba que justifica que exista el respaldo.
 *
 * No se puede comprobar desde aquí lo que ve alguien en EE. UU., así que se
 * simula lo único que importa de esa situación: la fuente principal no responde.
 * Con transportes de mentira, que además es la razón por la que `transport.ts`
 * es una interfaz y no una clase.
 */

import { describe, expect, it, vi } from 'vitest'
import { createFeed } from '@/market/feed'
import { createQuoteStore } from '@/market/store'
import type { Subscriptions, Transport } from '@/market/transport'
import type { ConnectionState, Quote, StreamEvent } from '@/market/types'

function quote(symbol: string, fields: Partial<Quote> = {}): Quote {
  return {
    symbol,
    last: 100,
    open: 100,
    high: 110,
    low: 90,
    volume: 1_000,
    quoteVolume: 1_000,
    previous: 100,
    updatedAt: 1_000,
    ...fields,
  }
}

type FakeTransport = Transport & {
  emit: (event: StreamEvent) => void
  goLive: () => void
  die: () => void
  subscriptions: Subscriptions | null
  started: number
  stopped: number
}

function fakeTransport(source: ConnectionState['source']): FakeTransport {
  const events = new Set<(event: StreamEvent) => void>()
  const states = new Set<(state: ConnectionState) => void>()
  let state: ConnectionState = {
    phase: 'connecting',
    source,
    lastMessageAt: null,
    attempt: 0,
    retryAt: null,
  }

  const setState = (phase: ConnectionState['phase']) => {
    state = { ...state, phase }
    for (const listener of states) listener(state)
  }

  const transport: FakeTransport = {
    source,
    started: 0,
    stopped: 0,
    subscriptions: null,
    start() {
      transport.started++
    },
    stop() {
      transport.stopped++
    },
    setSubscriptions(next) {
      transport.subscriptions = next
    },
    onEvent(listener) {
      events.add(listener)
      return () => events.delete(listener)
    },
    onStateChange(listener) {
      states.add(listener)
      return () => states.delete(listener)
    },
    getState: () => state,
    emit: (event) => {
      for (const listener of events) listener(event)
    },
    goLive: () => setState('live'),
    die: () => setState('offline'),
  }
  return transport
}

describe('createFeed con respaldo', () => {
  it('se queda con la primera fuente cuando responde', async () => {
    const binance = fakeTransport('binance')
    const kraken = fakeTransport('kraken')
    const store = createQuoteStore()
    const feed = createFeed({
      store,
      sources: [
        {
          transport: binance,
          fetchSnapshot: async () => [quote('BTCUSDT')],
          quoteAsset: 'USDT',
        },
        { transport: kraken, quoteAsset: 'USD' },
      ],
    })

    const arranque = feed.start()
    binance.goLive()
    await arranque

    expect(store.getIndex()).toEqual(['BTCUSDT'])
    expect(kraken.started).toBe(0)
    expect(feed.getConnectionState().source).toBe('binance')
  })

  // El caso de EE. UU.: la foto devuelve 451 y la tabla se quedaría vacía.
  it('pasa al respaldo cuando la foto de la principal falla', async () => {
    const binance = fakeTransport('binance')
    const kraken = fakeTransport('kraken')
    const store = createQuoteStore()
    const feed = createFeed({
      store,
      sources: [
        {
          transport: binance,
          fetchSnapshot: async () => {
            throw new Error('451')
          },
          quoteAsset: 'USDT',
        },
        { transport: kraken, quoteAsset: 'USD' },
      ],
    })

    const arranque = feed.start()
    binance.goLive()
    kraken.goLive()
    await arranque

    expect(binance.stopped).toBe(1)
    expect(kraken.started).toBe(1)
    expect(feed.getConnectionState().source).toBe('kraken')
  })

  it('pasa al respaldo cuando el socket de la principal se cierra', async () => {
    const binance = fakeTransport('binance')
    const kraken = fakeTransport('kraken')
    const feed = createFeed({
      sources: [
        {
          transport: binance,
          fetchSnapshot: async () => [quote('BTCUSDT')],
          quoteAsset: 'USDT',
        },
        { transport: kraken, quoteAsset: 'USD' },
      ],
    })

    const arranque = feed.start()
    binance.die()
    kraken.goLive()
    await arranque

    expect(kraken.started).toBe(1)
  })

  // Sin esto, caer al respaldo dejaría la tabla vacía con la conexión en verde:
  // la peor combinación posible, porque parece que funciona.
  it('cambia la moneda del filtro a la de la fuente que se quedó', async () => {
    const binance = fakeTransport('binance')
    const kraken = fakeTransport('kraken')
    const store = createQuoteStore()
    const feed = createFeed({
      store,
      sources: [
        {
          transport: binance,
          fetchSnapshot: async () => {
            throw new Error('451')
          },
          quoteAsset: 'USDT',
        },
        { transport: kraken, quoteAsset: 'USD' },
      ],
    })

    const arranque = feed.start()
    binance.goLive()
    kraken.goLive()
    await arranque

    expect(store.getFilter().quoteAsset).toBe('USD')

    // Y la foto que manda Kraken por el propio socket sí entra en el almacén.
    kraken.emit({ type: 'snapshot', quotes: [quote('BTCUSD')] })

    expect(store.getIndex()).toEqual(['BTCUSD'])
  })

  // Las operaciones son cosa de Binance: Kraken es el respaldo de la tabla, no
  // del detalle.
  it('solo calienta streams de operaciones en la fuente que lo pide', async () => {
    const binance = fakeTransport('binance')
    const store = createQuoteStore()
    const feed = createFeed({
      store,
      warmStreams: 2,
      sources: [
        {
          transport: binance,
          fetchSnapshot: async () => [
            quote('AUSDT', { quoteVolume: 300 }),
            quote('BUSDT', { quoteVolume: 200 }),
            quote('CUSDT', { quoteVolume: 100 }),
          ],
          quoteAsset: 'USDT',
          warmTrades: true,
        },
      ],
    })

    const arranque = feed.start()
    binance.goLive()
    await arranque

    expect(binance.subscriptions?.trades).toEqual(['AUSDT', 'BUSDT'])
  })

  it('no deja ninguna fuente abierta al parar', async () => {
    const binance = fakeTransport('binance')
    const kraken = fakeTransport('kraken')
    const feed = createFeed({
      sources: [
        {
          transport: binance,
          fetchSnapshot: async () => [quote('BTCUSDT')],
          quoteAsset: 'USDT',
        },
        { transport: kraken, quoteAsset: 'USD' },
      ],
    })

    const arranque = feed.start()
    binance.goLive()
    await arranque
    feed.stop()

    expect(binance.stopped).toBeGreaterThan(0)
    expect(kraken.stopped).toBeGreaterThan(0)
  })

  it('aplica los precios por el buffer y no uno a uno', async () => {
    const binance = fakeTransport('binance')
    const store = createQuoteStore()
    const aplicar = vi.spyOn(store, 'applyUpdates')
    const feed = createFeed({
      store,
      sources: [
        {
          transport: binance,
          fetchSnapshot: async () => [quote('BTCUSDT')],
          quoteAsset: 'USDT',
        },
      ],
    })

    const arranque = feed.start()
    binance.goLive()
    await arranque

    binance.emit({
      type: 'quotes',
      patches: [{ symbol: 'BTCUSDT', last: 101, updatedAt: 1_100 }],
    })
    binance.emit({
      type: 'quotes',
      patches: [{ symbol: 'BTCUSDT', last: 102, updatedAt: 1_200 }],
    })

    // Todavía no: el vaciado espera al cuadro.
    expect(aplicar).not.toHaveBeenCalled()
  })
})
