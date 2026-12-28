import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchHistory, pointFromKline } from '@/market/binance/history'
import { klinesUrl } from '@/market/binance/endpoints'
import type { Kline } from '@/market/binance/schema'

/**
 * Velas reales de `api/v3/klines`, capturadas tal y como llegan: **arrays, no
 * objetos**. Esa es justo la trampa de este endpoint, porque un formato
 * posicional se rompe en silencio si alguien cambia el orden.
 */
const FIXTURE = [
  [1798487100000, '48543.73000000', '48543.73000000', '48519.73000000', '48538.64000000', '10.24495000', 1798487159999, '497212.11974470', 2068, '5.21304000', '253001.34607360', '0'],
  [1798487160000, '48538.64000000', '48538.64000000', '48509.50000000', '48510.87000000', '41.03541000', 1798487219999, '1990863.79660760', 1824, '33.87532000', '1643455.50032830', '0'],
]

function respondWith(body: unknown, init?: { ok?: boolean; status?: number }) {
  const fetchMock = vi.fn<typeof fetch>(
    async () =>
      ({
        ok: init?.ok ?? true,
        status: init?.status ?? 200,
        statusText: init?.status === 451 ? 'Unavailable For Legal Reasons' : 'OK',
        json: async () => body,
      }) as unknown as Response,
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('pointFromKline', () => {
  // Los índices del formato posicional viven en una sola función. Si se
  // repartieran, un cambio de Binance habría que cazarlo en cinco sitios.
  it('toma la hora de apertura y el precio de cierre', () => {
    expect(pointFromKline(FIXTURE[0] as Kline)).toEqual({
      at: 1798487100000,
      price: 48538.64,
    })
  })
})

describe('klinesUrl', () => {
  it('pide una hora en velas de un minuto', () => {
    const url = new URL(klinesUrl('btcusdt'))

    expect(url.searchParams.get('symbol')).toBe('BTCUSDT')
    expect(url.searchParams.get('interval')).toBe('1m')
    expect(url.searchParams.get('limit')).toBe('60')
  })
})

describe('fetchHistory', () => {
  it('convierte las velas en puntos, en orden', async () => {
    respondWith(FIXTURE)

    expect(await fetchHistory('BTCUSDT')).toEqual([
      { at: 1798487100000, price: 48538.64 },
      { at: 1798487160000, price: 48510.87 },
    ])
  })

  // Un par retirado devuelve velas a cero. Un cero no es un precio bajo: es la
  // ausencia de precio, y dibujaría una caída a la nada.
  it('descarta las velas con precio cero', async () => {
    respondWith([
      [1, '0', '0', '0', '0', '0', 2, '0', 0, '0', '0', '0'],
      ...FIXTURE,
    ])

    const points = await fetchHistory('BCCBTC')

    expect(points).toHaveLength(2)
    expect(points.every((point) => point.price > 0)).toBe(true)
  })

  // Desde EE. UU. la respuesta es 451, y eso tiene que llegar a la ficha como
  // un fallo que se enseña, no como una gráfica vacía.
  it('lanza cuando Binance no responde con 200', async () => {
    respondWith([], { ok: false, status: 451 })

    await expect(fetchHistory('BTCUSDT')).rejects.toThrow('451')
  })

  // El único sitio donde un cambio de formato puede verse como un error claro
  // en vez de como una línea plana sin explicación.
  it('lanza si la forma no es la esperada', async () => {
    respondWith([{ openTime: 1, close: '2' }])

    await expect(fetchHistory('BTCUSDT')).rejects.toThrow('forma esperada')
  })

  it('pasa la señal de cancelación al fetch', async () => {
    const fetchMock = respondWith(FIXTURE)
    const controller = new AbortController()

    await fetchHistory('BTCUSDT', { signal: controller.signal })

    expect(fetchMock.mock.calls[0][1]?.signal).toBe(controller.signal)
  })
})
