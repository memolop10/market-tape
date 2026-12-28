import { afterEach, describe, expect, it, vi } from 'vitest'
import { TRADE_HISTORY } from '@/config'
import { createFlushScheduler, createUpdateBuffer } from '@/market/buffer'
import type { QuotePatch, Trade } from '@/market/types'

function patch(
  symbol: string,
  last: number,
  updatedAt: number,
  extra: Partial<QuotePatch> = {},
): QuotePatch {
  return { symbol, last, updatedAt, ...extra }
}

let siguienteId = 1

function trade(symbol: string, price: number, tradedAt: number): Trade {
  // El identificador lo manda Binance y es la clave de la lista en React: una
  // compuesta con hora y precio se repite, y React deja de reconciliar.
  return { id: siguienteId++, symbol, price, quantity: 1, tradedAt, buyerIsMaker: false }
}

describe('createUpdateBuffer', () => {
  // La prueba que define el proyecto: la pantalla solo puede enseñar el último.
  it('funde nueve precios del mismo símbolo en uno, el último', () => {
    const buffer = createUpdateBuffer()

    for (let i = 1; i <= 9; i++) buffer.push(patch('BTCUSDT', 48_000 + i, 1_000 + i))

    const { patches } = buffer.drain()

    expect(patches.size).toBe(1)
    expect(patches.get('BTCUSDT')).toMatchObject({ last: 48_009, updatedAt: 1_009 })
  })

  // Un `@trade` solo trae precio; si pisara el parche entero, la fila perdería el
  // volumen y el rango hasta el siguiente `!miniTicker@arr`, un segundo después.
  it('no borra los campos que el parche nuevo no trae', () => {
    const buffer = createUpdateBuffer()

    buffer.push(
      patch('BTCUSDT', 48_000, 1_000, {
        open: 47_000,
        high: 49_000,
        low: 46_000,
        volume: 1_234,
        quoteVolume: 5_678,
      }),
    )
    buffer.push(patch('BTCUSDT', 48_100, 1_050))

    expect(buffer.drain().patches.get('BTCUSDT')).toEqual({
      symbol: 'BTCUSDT',
      last: 48_100,
      open: 47_000,
      high: 49_000,
      low: 46_000,
      volume: 1_234,
      quoteVolume: 5_678,
      updatedAt: 1_050,
    })
  })

  // `!miniTicker@arr` resume el segundo anterior, así que puede llegar después de
  // una operación y traer una hora más vieja. Sin esta guarda el precio
  // retrocedería un tick durante un cuadro.
  it('no deja que un parche más viejo haga retroceder el precio', () => {
    const buffer = createUpdateBuffer()

    buffer.push(patch('BTCUSDT', 48_100, 1_050))
    buffer.push(patch('BTCUSDT', 48_000, 1_000, { volume: 9_999 }))

    const merged = buffer.drain().patches.get('BTCUSDT')

    expect(merged?.last).toBe(48_100)
    expect(merged?.updatedAt).toBe(1_050)
    // Los agregados de 24 h sí se toman: son del paquete más reciente.
    expect(merged?.volume).toBe(9_999)
  })

  it('mantiene un símbolo por entrada', () => {
    const buffer = createUpdateBuffer()

    buffer.push(patch('BTCUSDT', 48_000, 1_000))
    buffer.push(patch('ETHUSDT', 1_558, 1_000))
    buffer.push(patch('BTCUSDT', 48_050, 1_010))

    const { patches } = buffer.drain()

    expect([...patches.keys()]).toEqual(['BTCUSDT', 'ETHUSDT'])
    expect(patches.get('BTCUSDT')?.last).toBe(48_050)
  })

  it('empieza vacío el cuadro siguiente', () => {
    const buffer = createUpdateBuffer()
    buffer.push(patch('BTCUSDT', 48_000, 1_000))
    buffer.drain()

    const segundo = buffer.drain()

    expect(segundo.patches.size).toBe(0)
    expect(segundo.trades).toEqual([])
  })

  // El doble juego existe para esto: lo entregado no se vacía bajo los pies de
  // quien lo está recorriendo, aunque sigan entrando precios.
  it('lo entregado sigue siendo válido mientras se acumula el cuadro siguiente', () => {
    const buffer = createUpdateBuffer()
    buffer.push(patch('BTCUSDT', 48_000, 1_000))

    const entregado = buffer.drain()
    buffer.push(patch('ETHUSDT', 1_558, 1_100))

    expect(entregado.patches.size).toBe(1)
    expect(entregado.patches.get('BTCUSDT')?.last).toBe(48_000)
  })

  describe('operaciones', () => {
    // A diferencia de los precios, la cinta enseña la secuencia: pisarlas la
    // vaciaría.
    it('las encola en orden en vez de pisarlas', () => {
      const buffer = createUpdateBuffer()

      buffer.pushTrade(trade('BTCUSDT', 48_000, 1_000))
      buffer.pushTrade(trade('BTCUSDT', 48_010, 1_001))
      buffer.pushTrade(trade('BTCUSDT', 48_020, 1_002))

      expect(buffer.drain().trades.map((t) => t.price)).toEqual([
        48_000, 48_010, 48_020,
      ])
    })

    // Con la pestaña en segundo plano `requestAnimationFrame` no se dispara y el
    // socket sigue entregando: sin tope, diez minutos serían miles de objetos.
    it('tira las más viejas cuando nadie vacía', () => {
      const buffer = createUpdateBuffer()

      for (let i = 0; i < TRADE_HISTORY + 20; i++) {
        buffer.pushTrade(trade('BTCUSDT', 48_000 + i, 1_000 + i))
      }

      const { trades } = buffer.drain()

      expect(trades).toHaveLength(TRADE_HISTORY)
      expect(trades.at(-1)?.price).toBe(48_000 + TRADE_HISTORY + 19)
      expect(trades[0]?.price).toBe(48_000 + 20)
    })
  })

  describe('contadores', () => {
    it('cuenta los símbolos que esperan y los mensajes recibidos', () => {
      const buffer = createUpdateBuffer()

      buffer.push(patch('BTCUSDT', 48_000, 1_000))
      buffer.push(patch('BTCUSDT', 48_010, 1_010))
      buffer.push(patch('ETHUSDT', 1_558, 1_010))

      expect(buffer.pendingSymbols).toBe(2)
      expect(buffer.receivedSinceDrain).toBe(3)

      buffer.drain()

      expect(buffer.pendingSymbols).toBe(0)
      expect(buffer.receivedSinceDrain).toBe(0)
    })

    // El feed convierte cada operación también en un parche de precio: contarla
    // aquí la contaría dos veces.
    it('no cuenta las operaciones como mensajes', () => {
      const buffer = createUpdateBuffer()

      buffer.pushTrade(trade('BTCUSDT', 48_000, 1_000))

      expect(buffer.receivedSinceDrain).toBe(0)
    })
  })
})

describe('createFlushScheduler', () => {
  let callback: (() => void) | null = null
  let cancelled: number[] = []
  let raf = vi.fn<typeof requestAnimationFrame>()

  // `jsdom` sí tiene `requestAnimationFrame`, pero esperar cuadros de verdad en
  // una prueba la haría lenta y frágil. Aquí el cuadro se dispara a mano.
  function stubFrames() {
    callback = null
    cancelled = []
    raf = vi.fn<typeof requestAnimationFrame>((cb) => {
      callback = cb as () => void
      return 1
    })
    vi.stubGlobal('requestAnimationFrame', raf)
    vi.stubGlobal('cancelAnimationFrame', (handle: number) => {
      cancelled.push(handle)
    })
  }

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('pide un solo cuadro aunque se lo pidan cien veces', () => {
    stubFrames()
    const flush = vi.fn()
    const scheduler = createFlushScheduler(flush)

    for (let i = 0; i < 100; i++) scheduler.request()

    expect(raf).toHaveBeenCalledTimes(1)

    callback?.()

    expect(flush).toHaveBeenCalledTimes(1)
  })

  // Si el testigo se soltara después de vaciar, un precio que llega durante el
  // vaciado no podría reservar cuadro y la tabla se quedaría atrás.
  it('acepta una petición hecha durante el propio vaciado', () => {
    stubFrames()
    const scheduler = createFlushScheduler(() => {
      scheduler.request()
    })

    scheduler.request()
    callback?.()

    expect(raf).toHaveBeenCalledTimes(2)
  })

  it('cancela el cuadro pendiente al parar', () => {
    stubFrames()
    const flush = vi.fn()
    const scheduler = createFlushScheduler(flush)

    scheduler.request()
    scheduler.stop()

    expect(cancelled).toEqual([1])

    // Y vuelve a poder pedir cuadro después de parar.
    scheduler.request()

    expect(raf).toHaveBeenCalledTimes(2)
  })
})
