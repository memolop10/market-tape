import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchSnapshot, quoteFromTicker } from '@/market/binance/snapshot'
import type { Ticker24h } from '@/market/binance/schema'

/**
 * Respuestas reales de `api/v3/ticker/24hr`, recortadas pero no inventadas.
 *
 * BTCUSDT por el caso normal, SHIBUSDT porque sus ocho decimales son donde un
 * `parseFloat` descuidado pierde precisión, y BCCBTC porque es uno de los 612
 * pares retirados que la foto sigue trayendo con todo a cero.
 *
 * `askPrice` se añadió después, al crecer el esquema para el spread, y es el
 * tick siguiente al `bidPrice` de la captura en vez de un valor de la misma
 * respuesta: queda dicho para que nadie lo cite como dato de mercado.
 */
const FIXTURE = [
  {
    symbol: 'BTCUSDT',
    priceChange: '-720.13000000',
    priceChangePercent: '-1.449',
    lastPrice: '48972.08000000',
    bidPrice: '48972.17000000',
    askPrice: '48972.18000000',
    openPrice: '49692.21000000',
    highPrice: '50704.68000000',
    lowPrice: '48741.45000000',
    volume: '25043.56138000',
    quoteVolume: '1247210080.28039160',
    openTime: 1798176504002,
    closeTime: 1798262904002,
    count: 3825097,
  },
  {
    symbol: 'SHIBUSDT',
    priceChange: '-0.00000008',
    priceChangePercent: '-2.462',
    lastPrice: '0.00000317',
    bidPrice: '0.00000316',
    askPrice: '0.00000317',
    openPrice: '0.00000325',
    highPrice: '0.00000330',
    lowPrice: '0.00000315',
    volume: '587348230822.00',
    quoteVolume: '1892305.12661259',
    openTime: 1798176501009,
    closeTime: 1798262901009,
    count: 8597,
  },
  {
    symbol: 'BCCBTC',
    priceChange: '0.00000000',
    priceChangePercent: '0',
    lastPrice: '0.00000000',
    bidPrice: '0.00000000',
    askPrice: '0.00000000',
    openPrice: '0.00000000',
    highPrice: '0.00000000',
    lowPrice: '0.00000000',
    volume: '0.00000000',
    quoteVolume: '0.00000000',
    openTime: 1797256557820,
    closeTime: 1797342957820,
    count: 0,
  },
]

function respondWith(body: unknown, init?: { ok?: boolean; status?: number }) {
  // Tipado como el `fetch` de verdad para poder leer `mock.calls` con la forma
  // que tiene: la URL primero y las opciones después.
  const fetchMock = vi.fn<typeof fetch>(
    async () =>
      ({
        ok: init?.ok ?? true,
        status: init?.status ?? 200,
        statusText:
          init?.status === 451 ? 'Unavailable For Legal Reasons' : 'OK',
        json: async () => body,
      }) as unknown as Response,
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('quoteFromTicker', () => {
  it('convierte el texto de Binance en números', () => {
    const quote = quoteFromTicker(FIXTURE[0] as Ticker24h)

    expect(quote).toEqual({
      symbol: 'BTCUSDT',
      last: 48972.08,
      open: 49692.21,
      high: 50704.68,
      low: 48741.45,
      volume: 25043.56138,
      // Binance manda '1247210080.28039160' y un doble no llega a tanto: este es
      // el número que de verdad existe después de convertirlo.
      quoteVolume: 1247210080.2803917,
      bid: 48972.17,
      ask: 48972.18,
      previous: 48972.08,
      updatedAt: 1798262904002,
    })
  })

  // Ocho decimales es donde una conversión descuidada se come el dato.
  it('no pierde los decimales de un precio diminuto', () => {
    expect(quoteFromTicker(FIXTURE[1] as Ticker24h)?.last).toBe(0.00000317)
  })

  // Un cero no es un precio bajo: es la ausencia de precio.
  it('descarta los pares retirados, que vienen con todo a cero', () => {
    expect(quoteFromTicker(FIXTURE[2] as Ticker24h)).toBeNull()
  })

  it('arranca sin color: el precio anterior es el último', () => {
    const quote = quoteFromTicker(FIXTURE[0] as Ticker24h)
    expect(quote?.previous).toBe(quote?.last)
  })
})

describe('fetchSnapshot', () => {
  it('devuelve solo los símbolos con precio', async () => {
    respondWith(FIXTURE)

    const quotes = await fetchSnapshot()

    expect(quotes.map((q) => q.symbol)).toEqual(['BTCUSDT', 'SHIBUSDT'])
  })

  // El almacén no debe cargar con veinte campos que nadie mira.
  it('se queda solo con los campos del dominio', async () => {
    respondWith(FIXTURE)

    const [quote] = await fetchSnapshot()

    expect(Object.keys(quote).sort()).toEqual([
      'ask',
      'bid',
      'high',
      'last',
      'low',
      'open',
      'previous',
      'quoteVolume',
      'symbol',
      'updatedAt',
      'volume',
    ])
  })

  it('pide la foto entera cuando no se acota', async () => {
    const fetchMock = respondWith(FIXTURE)

    await fetchSnapshot()

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.binance.com/api/v3/ticker/24hr',
    )
  })

  // El resync de la fase 3 depende de esto: 1,9 MB para tapar un hueco de tres
  // segundos cuesta más que el hueco.
  it('acota la petición a los símbolos pedidos', async () => {
    const fetchMock = respondWith([FIXTURE[0]])

    await fetchSnapshot({ symbols: ['btcusdt'] })

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22%5D',
    )
  })

  it('pasa el aborto, para poder cancelar la foto', async () => {
    const fetchMock = respondWith(FIXTURE)
    const controller = new AbortController()

    await fetchSnapshot({ signal: controller.signal })

    expect(fetchMock.mock.calls[0][1]).toEqual({ signal: controller.signal })
  })

  // Binance está bloqueado en varios países y la petición sale del navegador de
  // quien abre el enlace: el 451 es un caso real, no una hipótesis.
  it('explica el fallo cuando Binance no responde con 200', async () => {
    respondWith(FIXTURE, { ok: false, status: 451 })

    await expect(fetchSnapshot()).rejects.toThrow(/451.*Kraken/s)
  })

  it('avisa de forma legible si Binance cambia la forma', async () => {
    respondWith([{ symbol: 'BTCUSDT', lastPrice: 48972.08 }])

    await expect(fetchSnapshot()).rejects.toThrow(
      /no tiene la forma esperada/,
    )
  })
})
