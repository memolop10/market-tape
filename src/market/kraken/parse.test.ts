import { describe, expect, it } from 'vitest'
import { toDomainSymbol, toStreamSymbol } from '@/market/kraken/endpoints'
import { parseKrakenMessage } from '@/market/kraken/parse'

/** Capturado del socket de Kraken, tal cual. */
const SNAPSHOT = JSON.stringify({
  channel: 'ticker',
  type: 'snapshot',
  data: [
    {
      symbol: 'ETH/USD',
      bid: 1528.26,
      bid_qty: 0.97660723,
      ask: 1528.38,
      ask_qty: 1.37893643,
      last: 1528.48,
      volume: 36958.61168157,
      vwap: 1582.37,
      low: 1520.53,
      high: 1616.59,
      change: -61.77,
      change_pct: -3.88,
      trades: 40430,
      timestamp: '2026-12-28T07:56:28.064013Z',
    },
  ],
})

const UPDATE = JSON.stringify({
  channel: 'ticker',
  type: 'update',
  data: [
    {
      symbol: 'BTC/USD',
      last: 47_900.1,
      volume: 1_234.5,
      vwap: 48_000,
      low: 47_000,
      high: 50_000,
      change: -800,
      change_pct: -1.64,
      bid: 47_900,
      ask: 47_901,
      trades: 10,
    },
  ],
})

describe('los nombres', () => {
  // El catálogo dice `XBT`, que es como Kraken llamó siempre a bitcoin, pero la
  // v2 del socket lo rechaza con «Currency pair not supported».
  it('traduce los nombres que la v2 renombró', () => {
    expect(toStreamSymbol('XBT/USD')).toBe('BTC/USD')
    expect(toStreamSymbol('XDG/USD')).toBe('DOGE/USD')
    expect(toStreamSymbol('ETH/USD')).toBe('ETH/USD')
  })

  // Sin barra, como los de Binance: el filtro compara con `endsWith` y el
  // almacén no debe enterarse de de dónde vino el símbolo.
  it('quita la barra para el dominio', () => {
    expect(toDomainSymbol('BTC/USD')).toBe('BTCUSD')
  })
})

describe('parseKrakenMessage', () => {
  // La foto y las actualizaciones llegan por el mismo canal con el mismo objeto
  // dentro: solo las distingue `type`. Confundirlas dejaría el almacén vacío,
  // porque un parche de un símbolo desconocido se tira.
  it('reconoce la foto como cotizaciones completas', () => {
    const event = parseKrakenMessage(SNAPSHOT)

    expect(event?.type).toBe('snapshot')
    if (event?.type !== 'snapshot') throw new Error('se esperaba una foto')
    expect(event.quotes[0]).toEqual({
      symbol: 'ETHUSD',
      last: 1528.48,
      // Kraken no manda la apertura, manda la variación absoluta.
      open: 1528.48 - -61.77,
      high: 1616.59,
      low: 1520.53,
      volume: 36958.61168157,
      // Ni el volumen en dólares: se deduce del precio medio ponderado.
      quoteVolume: 36958.61168157 * 1582.37,
      // El libro viene en el mismo ticker: Kraken no obliga a otro stream.
      bid: 1528.26,
      ask: 1528.38,
      previous: 1528.48,
      updatedAt: Date.parse('2026-12-28T07:56:28.064013Z'),
    })
  })

  it('reconoce las actualizaciones como parches', () => {
    const event = parseKrakenMessage(UPDATE)

    expect(event?.type).toBe('quotes')
    if (event?.type !== 'quotes') throw new Error('se esperaban parches')
    expect(event.patches[0]).toMatchObject({
      symbol: 'BTCUSD',
      last: 47_900.1,
      open: 48_700.1,
    })
    // El parche no trae el precio anterior: lo sabe el almacén.
    expect(event.patches[0]).not.toHaveProperty('previous')
  })

  // Sin hora del servidor se usa la local: una fila sin fecha se vería como una
  // foto vieja y la insignia diría que el dato está rancio.
  it('usa la hora local cuando el mensaje no trae la suya', () => {
    const antes = Date.now()
    const event = parseKrakenMessage(UPDATE)

    if (event?.type !== 'quotes') throw new Error('se esperaban parches')
    expect(event.patches[0].updatedAt).toBeGreaterThanOrEqual(antes)
  })

  it('tira el ruido del canal de estado y los latidos', () => {
    expect(parseKrakenMessage('{"channel":"heartbeat"}')).toBeNull()
    expect(
      parseKrakenMessage('{"channel":"status","type":"update","data":[{"system":"online"}]}'),
    ).toBeNull()
    expect(parseKrakenMessage('{"method":"subscribe","success":true}')).toBeNull()
  })

  it('no lanza con JSON roto', () => {
    expect(parseKrakenMessage('{"channel":')).toBeNull()
    expect(parseKrakenMessage('')).toBeNull()
  })
})
