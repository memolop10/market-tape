import { describe, expect, it, vi } from 'vitest'
import { TRADE_HISTORY } from '@/config'
import type { BufferedUpdates } from '@/market/buffer'
import { createQuoteStore } from '@/market/store'
import type { Quote, QuotePatch, SymbolId, Trade } from '@/market/types'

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

function updates(
  patches: QuotePatch[] = [],
  trades: Trade[] = [],
  received = patches.length + trades.length,
): BufferedUpdates {
  return {
    patches: new Map<SymbolId, QuotePatch>(patches.map((p) => [p.symbol, p])),
    trades,
    received,
  }
}

let siguienteId = 1

function trade(symbol: string, price: number, tradedAt: number): Trade {
  // El identificador lo manda Binance y es la clave de la lista en React: una
  // compuesta con hora y precio se repite, y React deja de reconciliar.
  return { id: siguienteId++, symbol, price, quantity: 1, tradedAt, buyerIsMaker: false }
}

function fakeClock(start = 0) {
  let value = start
  return {
    now: () => value,
    advance: (ms: number) => {
      value += ms
    },
  }
}

describe('createQuoteStore', () => {
  describe('la suscripción por clave', () => {
    // La regla que distingue esto de un almacén global: cuando llega el precio de
    // BTCUSDT se entera BTCUSDT y nadie más.
    it('solo avisa al símbolo que cambió', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT'), quote('ETHUSDT')])
      const btc = vi.fn()
      const eth = vi.fn()
      store.subscribeQuote('BTCUSDT', btc)
      store.subscribeQuote('ETHUSDT', eth)

      store.applyUpdates(updates([{ symbol: 'BTCUSDT', last: 101, updatedAt: 1_100 }]))

      expect(btc).toHaveBeenCalledTimes(1)
      expect(eth).not.toHaveBeenCalled()
    })

    // `!miniTicker@arr` reenvía cada segundo símbolos que no se han movido: sin
    // esta comprobación, un mercado quieto renderizaría igual que uno movido.
    it('no avisa cuando el parche no cambia nada', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT', { last: 100 })])
      const listener = vi.fn()
      store.subscribeQuote('BTCUSDT', listener)

      store.applyUpdates(updates([{ symbol: 'BTCUSDT', last: 100, updatedAt: 1_100 }]))

      expect(listener).not.toHaveBeenCalled()
    })

    it('deja de avisar al darse de baja', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT')])
      const listener = vi.fn()
      const unsubscribe = store.subscribeQuote('BTCUSDT', listener)

      unsubscribe()
      store.applyUpdates(updates([{ symbol: 'BTCUSDT', last: 101, updatedAt: 1_100 }]))

      expect(listener).not.toHaveBeenCalled()
    })
  })

  describe('la estabilidad de las referencias', () => {
    // Si la cotización se mutara en su sitio, un componente suscrito a ella no se
    // enteraría nunca: React compara por identidad.
    it('sustituye la cotización cuando cambia', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT')])
      const before = store.getQuote('BTCUSDT')

      store.applyUpdates(updates([{ symbol: 'BTCUSDT', last: 101, updatedAt: 1_100 }]))

      expect(store.getQuote('BTCUSDT')).not.toBe(before)
      expect(store.getQuote('BTCUSDT')?.last).toBe(101)
    })

    it('mantiene la referencia cuando no cambia', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT', { last: 100 })])
      const before = store.getQuote('BTCUSDT')

      store.applyUpdates(updates([{ symbol: 'BTCUSDT', last: 100, updatedAt: 1_100 }]))

      expect(store.getQuote('BTCUSDT')).toBe(before)
    })

    // Devolver `[]` recién creado haría que React avisara de «getSnapshot should
    // be cached» y entrara en bucle.
    it('devuelve siempre el mismo vacío', () => {
      const store = createQuoteStore()

      expect(store.getTrades('BTCUSDT')).toBe(store.getTrades('ETHUSDT'))
      expect(store.getIndex()).toBe(store.getIndex())
    })
  })

  describe('los parches', () => {
    // De los 3.779 símbolos de la foto, 612 llegan a cero y se descartan; el
    // stream puede traer cualquiera de ellos si revive.
    it('ignora los símbolos que no están en la foto', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT')])

      store.applyUpdates(updates([{ symbol: 'DESCONOCIDO', last: 5, updatedAt: 1_100 }]))

      expect(store.getQuote('DESCONOCIDO')).toBeUndefined()
      expect(store.getIndex()).toEqual(['BTCUSDT'])
    })

    it('conserva los campos que el parche no trae', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT', { volume: 1_234, high: 150 })])

      store.applyUpdates(updates([{ symbol: 'BTCUSDT', last: 101, updatedAt: 1_100 }]))

      expect(store.getQuote('BTCUSDT')).toMatchObject({
        last: 101,
        volume: 1_234,
        high: 150,
      })
    })

    it('guarda el precio anterior para el parpadeo', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT', { last: 100 })])

      store.applyUpdates(updates([{ symbol: 'BTCUSDT', last: 101, updatedAt: 1_100 }]))

      expect(store.getQuote('BTCUSDT')).toMatchObject({ previous: 100, last: 101 })
    })

    // Si el anterior se moviera con una actualización de volumen, la celda
    // parpadearía sin que el precio hubiera cambiado.
    it('no mueve el precio anterior cuando solo cambia el volumen', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT', { last: 100, previous: 95 })])

      store.applyUpdates(
        updates([{ symbol: 'BTCUSDT', volume: 2_000, updatedAt: 1_100 }]),
      )

      expect(store.getQuote('BTCUSDT')).toMatchObject({ previous: 95, last: 100 })
    })
  })

  describe('el índice', () => {
    it('avisa cuando el orden cambia de verdad', () => {
      const store = createQuoteStore()
      store.hydrate([
        quote('AUSDT', { quoteVolume: 300 }),
        quote('BUSDT', { quoteVolume: 100 }),
      ])
      const listener = vi.fn()
      store.subscribeIndex(listener)

      store.applyUpdates(
        updates([{ symbol: 'BUSDT', quoteVolume: 900, last: 101, updatedAt: 1_100 }]),
      )

      expect(listener).toHaveBeenCalledTimes(1)
      expect(store.getIndex()).toEqual(['BUSDT', 'AUSDT'])
    })

    // Es lo que impide que ordenar por volumen devuelva la tormenta de renders.
    it('no avisa cuando el precio se mueve sin alterar el orden', () => {
      const store = createQuoteStore()
      store.hydrate([
        quote('AUSDT', { quoteVolume: 300 }),
        quote('BUSDT', { quoteVolume: 100 }),
      ])
      const listener = vi.fn()
      store.subscribeIndex(listener)

      store.applyUpdates(updates([{ symbol: 'AUSDT', last: 101, updatedAt: 1_100 }]))

      expect(listener).not.toHaveBeenCalled()
    })

    // Ordenando alfabéticamente, un precio no puede cambiar el orden: ni siquiera
    // se intenta reconstruir.
    it('se salta el reordenado cuando se ordena por símbolo', () => {
      const store = createQuoteStore({ sort: { key: 'symbol', direction: 'asc' } })
      store.hydrate([quote('AUSDT'), quote('BUSDT')])
      const listener = vi.fn()
      store.subscribeIndex(listener)

      store.applyUpdates(updates([{ symbol: 'BUSDT', last: 999, updatedAt: 1_100 }]))

      expect(listener).not.toHaveBeenCalled()
      expect(store.getIndex()).toEqual(['AUSDT', 'BUSDT'])
    })
  })

  describe('el filtro y el orden', () => {
    // Un sábado con el mercado quieto, pulsar una columna tiene que responder
    // igual: no puede esperar al próximo precio.
    it('reconstruye el índice en el momento, sin esperar un precio', () => {
      const store = createQuoteStore()
      store.hydrate([
        quote('AUSDT', { quoteVolume: 300 }),
        quote('BUSDT', { quoteVolume: 100 }),
      ])
      const listener = vi.fn()
      store.subscribeIndex(listener)

      store.setSort({ key: 'quoteVolume', direction: 'asc' })

      expect(listener).toHaveBeenCalledTimes(1)
      expect(store.getIndex()).toEqual(['BUSDT', 'AUSDT'])
    })

    it('normaliza lo que se escribe en el filtro', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT'), quote('ETHUSDT')])

      store.setFilter({ query: '  btc ', quoteAsset: null })

      expect(store.getFilter().query).toBe('BTC')
      expect(store.getIndex()).toEqual(['BTCUSDT'])
    })

    it('no hace nada si el filtro no cambió', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT')])
      const listener = vi.fn()
      store.subscribeIndex(listener)

      store.setFilter({ query: '', quoteAsset: null })

      expect(listener).not.toHaveBeenCalled()
    })
  })

  describe('la foto', () => {
    // Durante el resync de la fase 3 el socket vuelve antes de que termine la
    // petición: la foto no puede pisar un precio más nuevo con uno más viejo.
    it('no pisa una cotización más nueva que ella', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT', { last: 100, updatedAt: 2_000 })])

      store.hydrate([quote('BTCUSDT', { last: 90, updatedAt: 1_000 })])

      expect(store.getQuote('BTCUSDT')?.last).toBe(100)
    })

    it('aplica la foto cuando es más nueva, y avisa', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT', { last: 100, updatedAt: 1_000 })])
      const listener = vi.fn()
      store.subscribeQuote('BTCUSDT', listener)

      store.hydrate([quote('BTCUSDT', { last: 120, updatedAt: 3_000 })])

      expect(store.getQuote('BTCUSDT')).toMatchObject({ last: 120, previous: 100 })
      expect(listener).toHaveBeenCalledTimes(1)
    })
  })

  describe('las operaciones', () => {
    it('las acumula en orden y las acota', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT')])

      for (let i = 0; i < TRADE_HISTORY + 10; i++) {
        store.applyUpdates(updates([], [trade('BTCUSDT', 100 + i, 1_000 + i)]))
      }

      const history = store.getTrades('BTCUSDT')

      expect(history).toHaveLength(TRADE_HISTORY)
      expect(history.at(-1)?.price).toBe(100 + TRADE_HISTORY + 9)
    })

    it('avisa una sola vez por símbolo aunque el cuadro traiga varias', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT')])
      const listener = vi.fn()
      store.subscribeTrades('BTCUSDT', listener)

      store.applyUpdates(
        updates(
          [],
          [
            trade('BTCUSDT', 100, 1_000),
            trade('BTCUSDT', 101, 1_001),
            trade('BTCUSDT', 102, 1_002),
          ],
        ),
      )

      expect(listener).toHaveBeenCalledTimes(1)
    })
  })

  describe('las cifras', () => {
    it('cuenta los mensajes recibidos, no los parches entregados', () => {
      const clock = fakeClock()
      const store = createQuoteStore({ now: clock.now })
      store.hydrate([quote('BTCUSDT')])

      store.applyUpdates(
        updates([{ symbol: 'BTCUSDT', last: 101, updatedAt: 1_100 }], [], 47),
      )

      const stats = store.getStats()

      expect(stats.messagesPerSecond).toBe(47)
      expect(stats.flushesPerSecond).toBe(1)
      expect(stats.symbolCount).toBe(1)
      expect(stats.visibleCount).toBe(1)
    })

    // Un panel suscrito al caudal se convertiría él mismo en parte del coste.
    it('no avisa más de una vez por segundo', () => {
      const clock = fakeClock()
      const store = createQuoteStore({ now: clock.now })
      store.hydrate([quote('BTCUSDT')])
      const listener = vi.fn()
      store.subscribeStats(listener)

      // Sesenta cuadros son 960 ms: todavía no ha pasado el segundo.
      for (let i = 0; i < 60; i++) {
        store.applyUpdates(
          updates([{ symbol: 'BTCUSDT', last: 100 + i, updatedAt: 1_100 + i }]),
        )
        clock.advance(16)
      }

      expect(listener).toHaveBeenCalledTimes(1)

      clock.advance(100)
      store.applyUpdates(updates([{ symbol: 'BTCUSDT', last: 999, updatedAt: 2_000 }]))

      expect(listener).toHaveBeenCalledTimes(2)
    })
  })

  // `@bookTicker` manda unas mil veces por segundo y **sin hora**. Es el parche
  // más frecuente del proyecto y el único que podía estropear la frescura.
  describe('los parches del libro', () => {
    it('actualizan compra y venta sin tocar el último precio', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT', { last: 100, bid: 99.9, ask: 100.1 })])

      store.applyUpdates(updates([{ symbol: 'BTCUSDT', bid: 99.95, ask: 100.05, updatedAt: 0 }]))

      const q = store.getQuote('BTCUSDT')
      expect(q?.bid).toBe(99.95)
      expect(q?.ask).toBe(100.05)
      expect(q?.last).toBe(100)
    })

    // Sin esto, el reloj de la cotización se iría a cero mil veces por segundo y
    // el resync siguiente pisaría con la foto precios que eran más nuevos.
    it('no hacen retroceder la hora de la cotización', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT', { updatedAt: 5_000 })])

      store.applyUpdates(updates([{ symbol: 'BTCUSDT', bid: 1, ask: 2, updatedAt: 0 }]))

      expect(store.getQuote('BTCUSDT')?.updatedAt).toBe(5_000)
    })

    // El parpadeo es del precio cruzado. Si el libro lo moviera, la tabla
    // parpadearía mil veces por segundo sin que nadie hubiera operado.
    it('no mueven el precio anterior, que es lo que hace parpadear', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT', { last: 100, previous: 100 })])

      store.applyUpdates(updates([{ symbol: 'BTCUSDT', bid: 101, ask: 102, updatedAt: 0 }]))

      expect(store.getQuote('BTCUSDT')?.previous).toBe(100)
    })
  })

  // El canal del modo de fuerza bruta. Es lo que el proyecto **no** hace, y por
  // eso tiene prueba: si un día alguien lo usa para algo normal, la tabla entera
  // volvería a renderizar con cada precio sin que nada parezca roto.
  describe('el canal de «algo cambió»', () => {
    it('avisa una vez por lote, traiga un símbolo o cien', () => {
      const store = createQuoteStore()
      store.hydrate(
        Array.from({ length: 100 }, (_, i) => quote(`S${i}USDT`, { quoteVolume: i })),
      )
      const listener = vi.fn()
      store.subscribeAnyChange(listener)

      store.applyUpdates(
        updates(
          Array.from({ length: 100 }, (_, i) => ({
            symbol: `S${i}USDT`,
            last: 200 + i,
            updatedAt: 1_100 + i,
          })),
        ),
      )

      expect(listener).toHaveBeenCalledTimes(1)
      expect(store.getVersion()).toBe(1)
    })

    // La versión ingenua renderiza porque llegó un mensaje, no porque el mensaje
    // trajera algo nuevo. Si el contador se saltara los lotes que no mueven
    // ningún precio, el «antes» saldría mejor de lo que es.
    it('sube aunque el lote no cambie ningún precio', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT')])

      store.applyUpdates(updates([{ symbol: 'BTCUSDT', last: 100, updatedAt: 1_100 }]))

      expect(store.getVersion()).toBe(1)
      expect(store.getQuote('BTCUSDT')?.last).toBe(100)
    })

    it('deja de avisar al darse de baja', () => {
      const store = createQuoteStore()
      store.hydrate([quote('BTCUSDT')])
      const listener = vi.fn()
      const off = store.subscribeAnyChange(listener)

      store.applyUpdates(updates([{ symbol: 'BTCUSDT', last: 101, updatedAt: 1_100 }]))
      off()
      store.applyUpdates(updates([{ symbol: 'BTCUSDT', last: 102, updatedAt: 1_200 }]))

      expect(listener).toHaveBeenCalledTimes(1)
    })
  })
})
