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
    bid: 99.9,
    ask: 100.1,
    previous: 100,
    updatedAt: 1_000,
    ...fields,
  }
}

type FakeTransport = Transport & {
  emit: (event: StreamEvent) => void
  goLive: () => void
  reconnecting: () => void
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
    reconnecting: () => setState('reconnecting'),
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
    // Y el libro de esos mismos pares, que es de donde sale el caudal: 200
    // `@bookTicker` son 944 mensajes por segundo medidos.
    expect(binance.subscriptions?.book).toEqual(['AUSDT', 'BUSDT'])
  })

  describe('cuando la fuente se cae y vuelve', () => {
    // La mitad de la reconexión que casi nadie hace: mientras no había conexión
    // el mercado siguió moviéndose, así que el stream reanudado solo trae lo que
    // cambie a partir de ahora. Sin la foto, los pares que se movieron durante
    // el hueco se quedarían con el precio de antes de la caída, en verde.
    it('pide la foto otra vez al recuperarse', async () => {
      const binance = fakeTransport('binance')
      const store = createQuoteStore()
      const foto = vi.fn(async () => [quote('BTCUSDT')])
      const feed = createFeed({
        store,
        sources: [{ transport: binance, fetchSnapshot: foto, quoteAsset: 'USDT' }],
      })

      const arranque = feed.start()
      binance.goLive()
      await arranque
      expect(foto).toHaveBeenCalledTimes(1)

      binance.reconnecting()
      binance.goLive()
      await vi.waitFor(() => expect(foto).toHaveBeenCalledTimes(2))
    })

    // Un parpadeo del socket que ni siquiera llegó a reconectar no justifica
    // traerse 1,9 MB otra vez.
    it('no la pide si nunca llegó a perder la conexión', async () => {
      const binance = fakeTransport('binance')
      const foto = vi.fn(async () => [quote('BTCUSDT')])
      const feed = createFeed({
        sources: [{ transport: binance, fetchSnapshot: foto, quoteAsset: 'USDT' }],
      })

      const arranque = feed.start()
      binance.goLive()
      await arranque

      binance.goLive()

      expect(foto).toHaveBeenCalledTimes(1)
    })

    // Kraken manda una foto nueva al resuscribirse, así que pedirla sería
    // trabajo de más.
    it('no pide foto a una fuente que no la sirve', async () => {
      const kraken = fakeTransport('kraken')
      const feed = createFeed({
        sources: [{ transport: kraken, quoteAsset: 'USD' }],
      })

      const arranque = feed.start()
      kraken.goLive()
      await arranque

      kraken.reconnecting()
      kraken.goLive()

      // Basta con que no lance: no hay foto que pedir.
      expect(feed.getConnectionState().source).toBe('kraken')
    })

    it('salta al respaldo cuando la principal agota sus reintentos', async () => {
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

      binance.die()
      kraken.goLive()

      await vi.waitFor(() =>
        expect(feed.getConnectionState().source).toBe('kraken'),
      )
    })
  })

  // Abandonar una fuente le deja el estado congelado en lo último que dijo, y lo
  // último suele ser «conectando». Sin esto, con las dos fuentes caídas la
  // insignia se quedaba en «Conectando…» para siempre.
  it('dice que no hay conexión cuando se acaban las fuentes', async () => {
    const binance = fakeTransport('binance')
    const kraken = fakeTransport('kraken')
    const avisos: string[] = []
    const feed = createFeed({
      sources: [
        {
          transport: binance,
          fetchSnapshot: async () => {
            throw new Error('sin red')
          },
          quoteAsset: 'USDT',
        },
        {
          transport: kraken,
          fetchSnapshot: async () => {
            throw new Error('sin red')
          },
          quoteAsset: 'USD',
        },
      ],
    })
    feed.onConnectionChange((state) => avisos.push(state.phase))

    const arranque = feed.start()
    binance.goLive()
    kraken.goLive()
    await arranque

    expect(feed.getConnectionState().phase).toBe('offline')
    expect(avisos.at(-1)).toBe('offline')
  })

  // Si devolviera un objeto nuevo en cada llamada, `useSyncExternalStore`
  // entraría en el bucle que React denuncia con «getSnapshot should be cached».
  it('devuelve siempre el mismo estado mientras no cambie nada', async () => {
    const binance = fakeTransport('binance')
    const feed = createFeed({
      sources: [
        {
          transport: binance,
          fetchSnapshot: async () => {
            throw new Error('sin red')
          },
          quoteAsset: 'USDT',
        },
      ],
    })

    const arranque = feed.start()
    binance.goLive()
    await arranque

    expect(feed.getConnectionState()).toBe(feed.getConnectionState())
  })

  // Devolver a Binance a quien acabó en Kraken por una caída pasajera: por eso
  // el reintento empieza por la primera fuente y no por la activa.
  it('el reintento manual vuelve a empezar por la fuente preferida', async () => {
    const binance = fakeTransport('binance')
    const kraken = fakeTransport('kraken')
    let fallar = true
    const feed = createFeed({
      sources: [
        {
          transport: binance,
          fetchSnapshot: async () => {
            if (fallar) throw new Error('451')
            return [quote('BTCUSDT')]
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
    expect(feed.getConnectionState().source).toBe('kraken')

    fallar = false
    const reintento = feed.retry()
    binance.goLive()
    await reintento

    expect(feed.getConnectionState().source).toBe('binance')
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

/**
 * La pausa, que es la pieza de la fase 4 que hace demostrable todo lo demás:
 * sin congelar la cinta no se puede leer una fila ni comparar dos modos sin
 * recargar.
 *
 * Todas estas pruebas corren en `immediate`, el modo que vacía en el acto. No es
 * por comodidad: es el caso que más cuesta: si la pausa aguanta al modo que
 * aplica cada mensaje sin esperar al cuadro, con `buffered` aguanta sola.
 */
describe('la pausa', () => {
  async function conFuente() {
    const binance = fakeTransport('binance')
    const store = createQuoteStore()
    const feed = createFeed({
      store,
      applyMode: 'immediate',
      sources: [
        {
          transport: binance,
          fetchSnapshot: async () => [quote('BTCUSDT', { last: 100 })],
          quoteAsset: 'USDT',
        },
      ],
    })

    const arranque = feed.start()
    binance.goLive()
    await arranque

    return { binance, store, feed }
  }

  it('deja de aplicar precios al almacén sin cerrar la conexión', async () => {
    const { binance, store, feed } = await conFuente()

    feed.pause()
    binance.emit({
      type: 'quotes',
      patches: [{ symbol: 'BTCUSDT', last: 200, updatedAt: 2_000 }],
    })

    expect(store.getQuote('BTCUSDT')?.last).toBe(100)
    // El socket ni se entera: pausar es dejar de vaciar el buffer, no
    // desconectar. Reanudar no tiene que esperar a ningún apretón de manos.
    expect(binance.stopped).toBe(0)
    expect(feed.isPaused()).toBe(true)
  })

  // El argumento del PLAN, comprobado: al reanudar no cae ninguna avalancha
  // porque el buffer ya fundió por símbolo mientras nadie miraba.
  it('reanudar entrega un solo lote con el último precio de cada símbolo', async () => {
    const { binance, store, feed } = await conFuente()
    const aplicar = vi.spyOn(store, 'applyUpdates')

    feed.pause()
    for (const [last, updatedAt] of [
      [101, 2_100],
      [102, 2_200],
      [103, 2_300],
    ]) {
      binance.emit({ type: 'quotes', patches: [{ symbol: 'BTCUSDT', last, updatedAt }] })
    }

    feed.resume()

    expect(aplicar).toHaveBeenCalledTimes(1)
    expect(store.getQuote('BTCUSDT')?.last).toBe(103)
    expect(feed.isPaused()).toBe(false)
  })

  // La foto no pasa por el buffer, se siembra, así que es la única que podía
  // colarse por debajo de la pausa y repintar la tabla entera.
  it('retiene la foto que llega durante la pausa', async () => {
    const { binance, store, feed } = await conFuente()

    feed.pause()
    binance.emit({ type: 'snapshot', quotes: [quote('ETHUSDT', { last: 7 })] })

    expect(store.getQuote('ETHUSDT')).toBeUndefined()

    feed.resume()

    expect(store.getQuote('ETHUSDT')?.last).toBe(7)
  })

  // Cada fuente cotiza contra otra moneda, así que al saltar a Kraken los pares
  // congelados en pantalla dejan de existir. Mantener la pausa dejaría la tabla
  // vacía con el botón diciendo «Reanudar».
  it('se deshace al cambiar de fuente', async () => {
    const binance = fakeTransport('binance')
    const kraken = fakeTransport('kraken')
    const avisos: boolean[] = []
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
    feed.onPauseChange((paused) => avisos.push(paused))

    const arranque = feed.start()
    binance.goLive()
    await arranque

    feed.pause()
    expect(avisos).toEqual([true])

    binance.die()
    kraken.goLive()

    await vi.waitFor(() => expect(feed.isPaused()).toBe(false))
    // Avisado, no solo cambiado: el botón y la insignia leen esto por
    // suscripción, y sin el aviso se quedarían diciendo «en pausa» sobre una
    // tabla que ya se mueve.
    expect(avisos).toEqual([true, false])
  })

  it('no avisa dos veces de lo mismo', async () => {
    const { feed } = await conFuente()
    const avisos: boolean[] = []
    feed.onPauseChange((paused) => avisos.push(paused))

    feed.pause()
    feed.pause()
    feed.resume()
    feed.resume()

    expect(avisos).toEqual([true, false])
  })
})

/**
 * La historia de la gráfica depende de la fuente, y eso la ficha tiene que
 * poder preguntarlo sin saber si manda Binance o Kraken.
 */
describe('la historia para la gráfica', () => {
  it('la ofrece cuando la fuente activa la sirve', async () => {
    const binance = fakeTransport('binance')
    const historia = vi.fn(async () => [{ at: 1_000, price: 100 }])
    const feed = createFeed({
      sources: [
        {
          transport: binance,
          fetchSnapshot: async () => [quote('BTCUSDT')],
          fetchHistory: historia,
          quoteAsset: 'USDT',
        },
      ],
    })

    const arranque = feed.start()
    binance.goLive()
    await arranque

    expect(feed.getHistoryFetcher()).toBe(historia)
  })

  // Kraken tiene su propio OHLC y haría falta otro normalizador. Mientras no
  // exista, la ficha tiene que poder **decirlo** en vez de enseñar un recuadro
  // vacío: devolver una función que falla sería la mentira cómoda.
  it('devuelve null cuando el respaldo tomó el mando', async () => {
    const binance = fakeTransport('binance')
    const kraken = fakeTransport('kraken')
    const feed = createFeed({
      sources: [
        {
          transport: binance,
          fetchSnapshot: async () => {
            throw new Error('451')
          },
          fetchHistory: vi.fn(async () => [{ at: 1_000, price: 100 }]),
          quoteAsset: 'USDT',
        },
        { transport: kraken, quoteAsset: 'USD' },
      ],
    })

    const arranque = feed.start()
    binance.goLive()
    kraken.goLive()
    await arranque

    expect(feed.getConnectionState().source).toBe('kraken')
    expect(feed.getHistoryFetcher()).toBeNull()
  })

  // Antes de que ninguna fuente responda tampoco hay historia que pedir, y
  // devolver la de la primera prometería datos de una conexión que no existe.
  it('devuelve null mientras no hay fuente activa', () => {
    const binance = fakeTransport('binance')
    const feed = createFeed({
      sources: [
        {
          transport: binance,
          fetchSnapshot: async () => [quote('BTCUSDT')],
          fetchHistory: vi.fn(async () => []),
          quoteAsset: 'USDT',
        },
      ],
    })

    expect(feed.getHistoryFetcher()).toBeNull()
  })
})

/**
 * Pedir y soltar: lo que la fase 5 tenía que demostrar.
 *
 * El tope de Binance son 1.024 streams por conexión, así que abrir veinte
 * fichas a lo largo de una sesión y no soltar nada rompe media hora después de
 * su causa. Esta es la prueba que convierte esa frase del plan en algo
 * comprobable.
 */
describe('el detalle, que pide y suelta suscripciones', () => {
  async function conDetalle() {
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
          fetchBook: async () => ({ lastUpdateId: 10, bids: [], asks: [] }),
          quoteAsset: 'USDT',
          warmTrades: true,
        },
      ],
    })

    const arranque = feed.start()
    binance.goLive()
    await arranque

    return { binance, feed, store }
  }

  it('añade la profundidad del símbolo al abrirlo y la quita al cerrarlo', async () => {
    const { binance, feed } = await conDetalle()
    expect(binance.subscriptions?.depth).toEqual([])

    feed.setDetailSymbol('AUSDT')
    expect(binance.subscriptions?.depth).toEqual(['AUSDT'])

    feed.setDetailSymbol(null)
    expect(binance.subscriptions?.depth).toEqual([])
  })

  // Lo caliente no se toca al abrir una ficha. Si la interfaz mandara el juego
  // entero, un descuido suyo apagaría el caudal de la tabla.
  it('no pisa los pares calientes', async () => {
    const { binance, feed } = await conDetalle()

    feed.setDetailSymbol('CUSDT')

    expect(binance.subscriptions?.trades).toEqual(['AUSDT', 'BUSDT', 'CUSDT'])
    expect(binance.subscriptions?.book).toEqual(['AUSDT', 'BUSDT'])

    feed.setDetailSymbol(null)

    expect(binance.subscriptions?.trades).toEqual(['AUSDT', 'BUSDT'])
  })

  // Abrir un par que ya estaba caliente no puede duplicar su stream: Binance
  // acepta el `SUBSCRIBE` repetido, pero el transporte contaría mal lo activo.
  it('no duplica las operaciones de un par ya caliente', async () => {
    const { binance, feed } = await conDetalle()

    feed.setDetailSymbol('AUSDT')

    expect(binance.subscriptions?.trades).toEqual(['AUSDT', 'BUSDT'])
  })

  it('cambia de símbolo sin dejar el anterior colgando', async () => {
    const { binance, feed } = await conDetalle()

    feed.setDetailSymbol('AUSDT')
    feed.setDetailSymbol('BUSDT')

    expect(binance.subscriptions?.depth).toEqual(['BUSDT'])
  })

  // El libro es de un símbolo concreto: al cambiar de fila, lo que se había
  // reconstruido del anterior no vale, y enseñarlo bajo el título nuevo sería
  // la peor forma de mentir, porque los números parecen correctos.
  it('tira el libro al cambiar de símbolo', async () => {
    const { binance, feed } = await conDetalle()

    feed.setDetailSymbol('AUSDT')
    await vi.waitFor(() => expect(feed.getBook()?.symbol).toBe('AUSDT'))

    binance.emit({
      type: 'depth',
      update: { symbol: 'AUSDT', firstId: 11, lastId: 12, bids: [{ price: 1, quantity: 2 }], asks: [] },
    })

    feed.setDetailSymbol('BUSDT')
    expect(feed.getBook()).toBeNull()
  })

  // La profundidad de un símbolo que ya no está abierto llega igual durante un
  // instante, entre el `UNSUBSCRIBE` y que Binance deje de mandar.
  it('ignora la profundidad de un símbolo que no es el abierto', async () => {
    const { binance, feed } = await conDetalle()
    feed.setDetailSymbol('AUSDT')
    await vi.waitFor(() => expect(feed.getBook()?.symbol).toBe('AUSDT'))

    const avisos = vi.fn()
    feed.subscribeBook(avisos)
    binance.emit({
      type: 'depth',
      update: { symbol: 'BUSDT', firstId: 11, lastId: 12, bids: [{ price: 9, quantity: 1 }], asks: [] },
    })

    expect(avisos).not.toHaveBeenCalled()
  })

  // Sin foto no hay libro: el stream manda diferencias y una diferencia sin
  // punto de partida no es un libro, es una lista de cambios.
  it('se queda sin libro, y lo dice, si la foto falla', async () => {
    const binance = fakeTransport('binance')
    const feed = createFeed({
      warmStreams: 1,
      sources: [
        {
          transport: binance,
          fetchSnapshot: async () => [quote('AUSDT')],
          fetchBook: async () => {
            throw new Error('451')
          },
          quoteAsset: 'USDT',
          warmTrades: true,
        },
      ],
    })

    const arranque = feed.start()
    binance.goLive()
    await arranque

    feed.setDetailSymbol('AUSDT')
    await vi.waitFor(() => expect(binance.subscriptions?.depth).toEqual(['AUSDT']))

    expect(feed.getBook()).toBeNull()
  })

  // Kraken es el respaldo de la tabla, no del detalle: no tiene streams por
  // símbolo y pedírselos sería ruido.
  it('no pide streams por símbolo al respaldo', async () => {
    const kraken = fakeTransport('kraken')
    const feed = createFeed({
      sources: [{ transport: kraken, quoteAsset: 'USD' }],
    })

    const arranque = feed.start()
    kraken.goLive()
    await arranque

    feed.setDetailSymbol('BTCUSD')

    expect(kraken.subscriptions?.depth).toEqual([])
    expect(kraken.subscriptions?.trades).toEqual([])
  })
})
