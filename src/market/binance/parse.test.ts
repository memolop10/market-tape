import { describe, expect, it } from 'vitest'
import { parseMessage } from '@/market/binance/parse'

/**
 * Mensajes capturados del socket, tal y como llegan: cadenas, no objetos.
 *
 * Están verbatim a propósito. Un fixture escrito a mano acaba pareciéndose a lo
 * que el código espera en vez de a lo que Binance manda, que es justo el error
 * que este paso tiene que cazar.
 */
const MINI_TICKER_ARR = `[
  {"e":"24hrMiniTicker","E":1798267189017,"s":"BTCUSDT","c":"48986.19000000","o":"49738.47000000","h":"50704.68000000","l":"48741.45000000","v":"24536.62965000","q":"1221531485.37502590"},
  {"e":"24hrMiniTicker","E":1798267189061,"s":"UNIUSDT","c":"4.40500000","o":"4.49700000","h":"4.61900000","l":"4.34300000","v":"3462279.24000000","q":"15488794.58327000"}
]`

const TRADE = `{"e":"trade","E":1798248046841,"s":"ETHUSDT","t":4619126526,"p":"1589.02000000","q":"0.00330000","T":1798248046840,"m":false,"M":true}`

const SUBSCRIBE_OK = `{"result":null,"id":1}`

const SUBSCRIPTION_LIST = `{"result":["!ticker@arr","!miniTicker@arr"],"id":3}`

// Capturado del socket: `@bookTicker` llega **sin `e` y sin `E`**, que es lo
// que obliga a reconocerlo por la forma y lo que deja su parche sin hora.
const BOOK_TICKER = `{"u":106184798730,"s":"BTCUSDT","b":"48577.09000000","B":"3.29715000","a":"48577.10000000","A":"3.50666000"}`

const DEPTH_UPDATE = `{"e":"depthUpdate","E":1798267189017,"s":"BTCUSDT","U":1,"u":2,"b":[["48986.00","1.5"]],"a":[["48987.00","2.0"]]}`

describe('parseMessage con !miniTicker@arr', () => {
  it('convierte el paquete entero en parches con números', () => {
    const event = parseMessage(MINI_TICKER_ARR)

    expect(event).toEqual({
      type: 'quotes',
      patches: [
        {
          symbol: 'BTCUSDT',
          last: 48986.19,
          open: 49738.47,
          high: 50704.68,
          low: 48741.45,
          volume: 24536.62965,
          quoteVolume: 1221531485.375026,
          updatedAt: 1798267189017,
        },
        {
          symbol: 'UNIUSDT',
          last: 4.405,
          open: 4.497,
          high: 4.619,
          low: 4.343,
          volume: 3462279.24,
          quoteVolume: 15488794.58327,
          updatedAt: 1798267189061,
        },
      ],
    })
  })

  // Cada símbolo trae su propia `E` dentro del mismo paquete: 017 y 061 en la
  // captura de arriba. Usar la del primero para todos envejecería mal.
  it('respeta la hora de cada símbolo, no la del paquete', () => {
    const event = parseMessage(MINI_TICKER_ARR)
    if (event?.type !== 'quotes') throw new Error('se esperaban cotizaciones')

    expect(event.patches[0].updatedAt).not.toBe(event.patches[1].updatedAt)
  })

  // El parche no trae `previous`: el precio anterior lo sabe el almacén, que es
  // quien tiene el actual antes de pisarlo.
  it('no inventa el precio anterior', () => {
    const event = parseMessage(MINI_TICKER_ARR)
    if (event?.type !== 'quotes') throw new Error('se esperaban cotizaciones')

    expect(event.patches[0]).not.toHaveProperty('previous')
  })

  it('aguanta un paquete vacío', () => {
    expect(parseMessage('[]')).toEqual({ type: 'quotes', patches: [] })
  })
})

describe('parseMessage con @trade', () => {
  it('convierte la operación', () => {
    expect(parseMessage(TRADE)).toEqual({
      type: 'trade',
      trade: {
        symbol: 'ETHUSDT',
        price: 1589.02,
        quantity: 0.0033,
        tradedAt: 1798248046840,
        buyerIsMaker: false,
      },
    })
  })

  // Binance manda la hora del evento (`E`) y la de la operación (`T`), y se
  // llevan un milisegundo. En una cinta de operaciones importa cuándo se cruzó.
  it('usa la hora de la operación y no la del evento', () => {
    const event = parseMessage(TRADE)
    if (event?.type !== 'trade') throw new Error('se esperaba una operación')

    expect(event.trade.tradedAt).toBe(1798248046840)
    expect(event.trade.tradedAt).not.toBe(1798248046841)
  })
})

describe('parseMessage con respuestas de control', () => {
  it('reconoce la confirmación de un SUBSCRIBE', () => {
    expect(parseMessage(SUBSCRIBE_OK)).toEqual({
      type: 'control',
      subscriptions: undefined,
    })
  })

  it('reconoce la lista de suscripciones', () => {
    expect(parseMessage(SUBSCRIPTION_LIST)).toEqual({
      type: 'control',
      subscriptions: ['!ticker@arr', '!miniTicker@arr'],
    })
  })
})

describe('parseMessage con lo que no entiende', () => {
  // Hasta la fase 5. Está probado para que el día que deje de devolver `null`
  // sea una decisión y no un descubrimiento.
  it('tira la profundidad del libro', () => {
    expect(parseMessage(DEPTH_UPDATE)).toBeNull()
  })

  // Un mensaje truncado no puede tumbar el socket.
  it('no lanza con JSON roto', () => {
    expect(parseMessage('{"e":"trade","s":')).toBeNull()
    expect(parseMessage('')).toBeNull()
  })

  it('tira lo que no es un objeto', () => {
    expect(parseMessage('null')).toBeNull()
    expect(parseMessage('42')).toBeNull()
  })

  /**
   * La trampa cara: con `/stream?streams=` cada mensaje viene envuelto y aquí
   * todo devolvería `null` sin un solo error. La pantalla se quedaría quieta con
   * el socket conectado.
   */
  it('devuelve null con el envoltorio de /stream, que es el fallo mudo', () => {
    const envuelto = `{"stream":"ethusdt@trade","data":${TRADE}}`

    expect(parseMessage(envuelto)).toBeNull()
  })
})

/**
 * La palanca del caudal de la fase 4: 200 de estos son 944 mensajes por
 * segundo. Si el parseo se los comiera, la medición contaría mensajes que el
 * proyecto no procesa.
 */
describe('parseMessage con @bookTicker', () => {
  it('reconoce el mensaje que llega sin nombre de evento', () => {
    expect(parseMessage(BOOK_TICKER)).toEqual({
      type: 'quotes',
      patches: [
        {
          symbol: 'BTCUSDT',
          bid: 48577.09,
          ask: 48577.1,
          // Sin hora a propósito: el mensaje no la trae, y poner la de llegada
          // dejaría el reloj de la cotización a merced del reloj del navegador.
          updatedAt: 0,
        },
      ],
    })
  })

  // Lo alto del libro no es una operación. Escribirlo en `last` movería el
  // precio de la tabla —y su parpadeo— con un cruce que no ocurrió.
  it('no toca el último precio', () => {
    const event = parseMessage(BOOK_TICKER)
    if (event?.type !== 'quotes') throw new Error('se esperaban parches')

    expect(event.patches[0].last).toBeUndefined()
  })

  // La respuesta a un SUBSCRIBE tampoco trae `e`: si se reconociera el libro
  // solo por «no tiene evento», cada control entraría como parche vacío.
  it('no confunde la respuesta de control con un libro', () => {
    expect(parseMessage(SUBSCRIBE_OK)).toEqual({ type: 'control' })
  })
})
