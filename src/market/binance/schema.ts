/**
 * El único sitio del proyecto donde se valida.
 *
 * La foto REST se valida porque llega una vez al cargar y otra por reconexión:
 * ahí el coste de Zod es irrelevante y el beneficio es real, porque un cambio
 * de formato se vería como un error claro y no como una tabla de `NaN`. El
 * stream no se valida: a cientos de mensajes por segundo, validar se come el
 * presupuesto del cuadro entero.
 */

import { z } from 'zod'

/**
 * Solo los campos que se usan.
 *
 * Binance manda quince más —`firstId`, `count`, `weightedAvgPrice`…— y
 * `z.object` los descarta. Declararlos obligaría a mantener un esquema que a
 * nadie le importa.
 */
export const ticker24hSchema = z.object({
  symbol: z.string(),
  lastPrice: z.string(),
  openPrice: z.string(),
  highPrice: z.string(),
  lowPrice: z.string(),
  volume: z.string(),
  quoteVolume: z.string(),
  /** Lo alto del libro en el momento de la foto, antes de que llegue el stream. */
  bidPrice: z.string(),
  askPrice: z.string(),
  /** Cierre de la ventana de 24 h: la hora más reciente que trae la foto. */
  closeTime: z.number(),
})

export const snapshotSchema = z.array(ticker24hSchema)

/**
 * Una vela, que Binance manda como **array y no como objeto**.
 *
 * Por eso aquí hay una tupla con `rest`: las posiciones 0 y 4 son las que se
 * usan —hora de apertura y precio de cierre— y las demás se aceptan sin
 * describirlas. Declarar las doce obligaría a mantener un esquema de campos que
 * nadie lee, y dejarlo en `z.array(z.unknown())` no cazaría el día que Binance
 * cambie el orden, que es justo lo que un formato posicional permite romper en
 * silencio.
 */
export const klineSchema = z
  .tuple([
    /** Hora de apertura, en ms. */
    z.number(),
    /** Apertura, máximo, mínimo y cierre, como texto. */
    z.string(),
    z.string(),
    z.string(),
    z.string(),
  ])
  .rest(z.unknown())

export const historySchema = z.array(klineSchema)

/** La vela cruda, ya validada. Posicional: `[openTime, open, high, low, close]`. */
export type Kline = z.infer<typeof klineSchema>

/**
 * La foto del libro.
 *
 * `lastUpdateId` es el campo que importa de verdad: es el que dice en qué punto
 * de la secuencia está esta foto, y sin él no hay forma de empalmarla con el
 * stream diferencial.
 */
const bookLevelSchema = z.tuple([z.string(), z.string()])

export const bookSchema = z.object({
  lastUpdateId: z.number(),
  bids: z.array(bookLevelSchema),
  asks: z.array(bookLevelSchema),
})

export type WireBook = z.infer<typeof bookSchema>

/**
 * La forma del REST, que **no** es la del stream: nombres largos en vez de
 * claves de una letra. Por eso cada fuente lleva su propio normalizador.
 */
export type Ticker24h = z.infer<typeof ticker24hSchema>
