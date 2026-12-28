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
 * La forma del REST, que **no** es la del stream: nombres largos en vez de
 * claves de una letra. Por eso cada fuente lleva su propio normalizador.
 */
export type Ticker24h = z.infer<typeof ticker24hSchema>
