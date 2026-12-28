import { describe, expect, it } from 'vitest'
import { applyDepthUpdate, createLocalBook, topOfBook } from '@/market/book'
import type { DepthUpdate } from '@/market/types'

const FOTO = {
  lastUpdateId: 100,
  bids: [
    { price: 10, quantity: 1 },
    { price: 9, quantity: 2 },
  ],
  asks: [
    { price: 11, quantity: 1 },
    { price: 12, quantity: 3 },
  ],
}

function update(firstId: number, lastId: number, cambios: Partial<DepthUpdate> = {}): DepthUpdate {
  return { symbol: 'BTCUSDT', firstId, lastId, bids: [], asks: [], ...cambios }
}

describe('el libro local', () => {
  // Regla 1: el socket ya entregaba mientras la foto viajaba por HTTP, así que
  // lo primero que llega suele ser más viejo que ella.
  it('tira lo anterior a la foto', () => {
    const book = createLocalBook('BTCUSDT', FOTO)

    expect(applyDepthUpdate(book, update(90, 95, { bids: [{ price: 10, quantity: 99 }] }))).toBe('ignored')
    expect(book.bids.get(10)).toBe(1)
  })

  // Regla 2: el primero bueno es el que contiene el hueco siguiente a la foto,
  // no el que empieza justo en él.
  it('empalma con la foto cuando el mensaje contiene su hueco', () => {
    const book = createLocalBook('BTCUSDT', FOTO)

    expect(applyDepthUpdate(book, update(98, 105, { bids: [{ price: 10, quantity: 5 }] }))).toBe('applied')
    expect(book.bids.get(10)).toBe(5)
    expect(book.lastUpdateId).toBe(105)
  })

  it('denuncia el hueco si el primer mensaje empieza más allá de la foto', () => {
    const book = createLocalBook('BTCUSDT', FOTO)

    // La foto se quedó en 100 y esto empieza en 103: 101 y 102 no los vio nadie.
    expect(applyDepthUpdate(book, update(103, 110))).toBe('gap')
  })

  // Regla 3: a partir del primero, cada mensaje empieza donde acabó el anterior.
  it('encadena los mensajes siguientes y denuncia el salto', () => {
    const book = createLocalBook('BTCUSDT', FOTO)
    applyDepthUpdate(book, update(101, 105))

    expect(applyDepthUpdate(book, update(106, 108))).toBe('applied')
    expect(applyDepthUpdate(book, update(110, 112))).toBe('gap')
    // Y el libro se queda como estaba: aplicar a medias sería peor que no
    // aplicar, porque el error no se vería hasta mucho después.
    expect(book.lastUpdateId).toBe(108)
  })

  // Regla 4. Es la que convierte un libro en una escalera con escalones
  // fantasma: cantidad cero se lee como «aquí hay oferta» y no la hay.
  it('borra el escalón cuando la cantidad llega a cero', () => {
    const book = createLocalBook('BTCUSDT', FOTO)
    applyDepthUpdate(book, update(101, 102, { bids: [{ price: 9, quantity: 0 }] }))

    expect(book.bids.has(9)).toBe(false)
  })

  it('añade escalones nuevos y actualiza los que ya estaban', () => {
    const book = createLocalBook('BTCUSDT', FOTO)
    applyDepthUpdate(
      book,
      update(101, 102, {
        bids: [{ price: 9.5, quantity: 7 }],
        asks: [{ price: 11, quantity: 4 }],
      }),
    )

    expect(book.bids.get(9.5)).toBe(7)
    expect(book.asks.get(11)).toBe(4)
  })

  it('ordena cada lado hacia su mejor precio y recorta a la profundidad pedida', () => {
    const book = createLocalBook('BTCUSDT', {
      lastUpdateId: 1,
      bids: [
        { price: 9, quantity: 1 },
        { price: 10, quantity: 1 },
        { price: 8, quantity: 1 },
      ],
      asks: [
        { price: 12, quantity: 1 },
        { price: 11, quantity: 1 },
        { price: 13, quantity: 1 },
      ],
    })

    const top = topOfBook(book, 2)

    // La mejor compra es la más alta; la mejor venta, la más baja.
    expect(top.bids.map((l) => l.price)).toEqual([10, 9])
    expect(top.asks.map((l) => l.price)).toEqual([11, 12])
  })

  it('no se queda con los ceros que pueda traer la propia foto', () => {
    const book = createLocalBook('BTCUSDT', {
      lastUpdateId: 1,
      bids: [{ price: 10, quantity: 0 }],
      asks: [],
    })

    expect(book.bids.size).toBe(0)
  })
})
