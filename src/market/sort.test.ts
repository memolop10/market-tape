import { describe, expect, it } from 'vitest'
import { buildIndex, changePercent, spreadBps } from '@/market/sort'
import type { Filter, Quote, Sort, SymbolId } from '@/market/types'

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

function mapOf(...quotes: Quote[]): Map<SymbolId, Quote> {
  return new Map(quotes.map((q) => [q.symbol, q]))
}

const NO_FILTER: Filter = { query: '', quoteAsset: null }

function build(
  quotes: Map<SymbolId, Quote>,
  sort: Sort,
  filter: Filter = NO_FILTER,
  previous: readonly SymbolId[] = [],
) {
  return buildIndex({ quotes, sort, filter, previous })
}

describe('changePercent', () => {
  it('calcula la variación sobre la apertura de 24 h', () => {
    expect(changePercent(quote('BTCUSDT', { last: 110, open: 100 }))).toBeCloseTo(10)
    expect(changePercent(quote('BTCUSDT', { last: 95, open: 100 }))).toBeCloseTo(-5)
  })

  // Un par recién listado puede traer apertura en cero, y un `Infinity` en el
  // comparador dejaría esa fila la primera de la tabla para siempre.
  it('devuelve cero cuando no hay apertura, en vez de infinito', () => {
    expect(changePercent(quote('NEWUSDT', { last: 5, open: 0 }))).toBe(0)
  })
})

describe('buildIndex', () => {
  describe('filtro', () => {
    it('busca por texto dentro del símbolo', () => {
      const quotes = mapOf(quote('BTCUSDT'), quote('ETHUSDT'), quote('BTCEUR'))

      const index = build(quotes, { key: 'symbol', direction: 'asc' }, {
        query: 'BTC',
        quoteAsset: null,
      })

      expect(index).toEqual(['BTCEUR', 'BTCUSDT'])
    })

    it('acota por moneda de cotización', () => {
      const quotes = mapOf(quote('BTCUSDT'), quote('BTCEUR'), quote('ETHUSDT'))

      const index = build(quotes, { key: 'symbol', direction: 'asc' }, {
        query: '',
        quoteAsset: 'USDT',
      })

      expect(index).toEqual(['BTCUSDT', 'ETHUSDT'])
    })

    // La foto ya los descarta, pero el stream puede traer uno a cero.
    it('deja fuera los símbolos sin precio', () => {
      const quotes = mapOf(quote('BTCUSDT'), quote('DEADBTC', { last: 0 }))

      expect(build(quotes, { key: 'symbol', direction: 'asc' })).toEqual(['BTCUSDT'])
    })
  })

  describe('orden', () => {
    it('ordena por volumen, lo más líquido primero', () => {
      const quotes = mapOf(
        quote('AUSDT', { quoteVolume: 10 }),
        quote('BUSDT', { quoteVolume: 300 }),
        quote('CUSDT', { quoteVolume: 50 }),
      )

      expect(build(quotes, { key: 'quoteVolume', direction: 'desc' })).toEqual([
        'BUSDT',
        'CUSDT',
        'AUSDT',
      ])
    })

    it('ordena por precio y por variación', () => {
      const quotes = mapOf(
        quote('AUSDT', { last: 5, open: 10 }),
        quote('BUSDT', { last: 20, open: 10 }),
      )

      expect(build(quotes, { key: 'last', direction: 'asc' })).toEqual([
        'AUSDT',
        'BUSDT',
      ])
      expect(build(quotes, { key: 'changePercent', direction: 'desc' })).toEqual([
        'BUSDT',
        'AUSDT',
      ])
    })

    it('ordena alfabéticamente en los dos sentidos', () => {
      const quotes = mapOf(quote('BUSDT'), quote('AUSDT'), quote('CUSDT'))

      expect(build(quotes, { key: 'symbol', direction: 'asc' })).toEqual([
        'AUSDT',
        'BUSDT',
        'CUSDT',
      ])
      expect(build(quotes, { key: 'symbol', direction: 'desc' })).toEqual([
        'CUSDT',
        'BUSDT',
        'AUSDT',
      ])
    })

    // Sin desempate, dos filas con el mismo volumen cambiarían de sitio entre
    // cuadros según cómo le diera al ordenador, y la tabla temblaría sola.
    it('desempata por símbolo para que el orden no tiemble', () => {
      const quotes = mapOf(
        quote('ZUSDT', { quoteVolume: 100 }),
        quote('AUSDT', { quoteVolume: 100 }),
        quote('MUSDT', { quoteVolume: 100 }),
      )

      const once = build(quotes, { key: 'quoteVolume', direction: 'desc' })
      const twice = build(quotes, { key: 'quoteVolume', direction: 'desc' })

      expect(once).toEqual(['AUSDT', 'MUSDT', 'ZUSDT'])
      expect(twice).toEqual(once)
    })
  })

  // De esto depende que la tabla no renderice cuando lo único que se movió fue un
  // precio que no cambia la posición de nadie.
  describe('estabilidad de la referencia', () => {
    it('devuelve el índice anterior cuando el orden resultante es el mismo', () => {
      const quotes = mapOf(
        quote('AUSDT', { quoteVolume: 300 }),
        quote('BUSDT', { quoteVolume: 100 }),
      )
      const previous = build(quotes, { key: 'quoteVolume', direction: 'desc' })

      const again = build(
        mapOf(
          quote('AUSDT', { quoteVolume: 310 }),
          quote('BUSDT', { quoteVolume: 105 }),
        ),
        { key: 'quoteVolume', direction: 'desc' },
        NO_FILTER,
        previous,
      )

      expect(again).toBe(previous)
    })

    it('devuelve un índice nuevo cuando dos filas se cruzan', () => {
      const previous: readonly SymbolId[] = ['AUSDT', 'BUSDT']

      const next = build(
        mapOf(
          quote('AUSDT', { quoteVolume: 100 }),
          quote('BUSDT', { quoteVolume: 300 }),
        ),
        { key: 'quoteVolume', direction: 'desc' },
        NO_FILTER,
        previous,
      )

      expect(next).not.toBe(previous)
      expect(next).toEqual(['BUSDT', 'AUSDT'])
    })
  })
})

describe('spreadBps', () => {
  it('da los puntos básicos entre la mejor compra y la mejor venta', () => {
    // Un par líquido: un centavo sobre 48.577 son dos décimas de punto básico.
    expect(spreadBps(quote('BTCUSDT', { bid: 48577.09, ask: 48577.1 }))).toBeCloseTo(0.002, 3)
    // Y uno que no lo es: 1 % de diferencia son 100 pb.
    expect(spreadBps(quote('XUSDT', { bid: 99, ask: 100 }))).toBeCloseTo(100, 6)
  })

  // Cero no es un spread estrecho: es que no hay libro. Devolverlo como 0
  // pondría a los pares sin libro como los más líquidos de la tabla.
  it('devuelve NaN cuando no hay libro', () => {
    expect(spreadBps(quote('XUSDT', { bid: 0, ask: 0 }))).toBeNaN()
    expect(spreadBps(quote('XUSDT', { bid: 0, ask: 100 }))).toBeNaN()
  })

  // Pasa de verdad en los pares dormidos: el libro cruzado se ve un instante.
  it('devuelve NaN si el libro llega cruzado', () => {
    expect(spreadBps(quote('XUSDT', { bid: 101, ask: 100 }))).toBeNaN()
  })
})
