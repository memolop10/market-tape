/**
 * Lo que Kraken manda por el cable.
 *
 * A diferencia de Binance, aquí los números **vienen como números** y la
 * variación de 24 h viene hecha. Kraken es más cómodo de consumir y más pobre de
 * caudal; las dos cosas son ciertas a la vez.
 */

/** Un ticker de la v2. Mismo objeto en la foto inicial y en las actualizaciones. */
export type WireKrakenTicker = {
  /** Con barra: `BTC/USD`. */
  symbol: string
  last: number
  /** Volumen en moneda base de las últimas 24 h. */
  volume: number
  /** Precio medio ponderado de 24 h. Con él se deduce el volumen en dólares. */
  vwap: number
  low: number
  high: number
  /** Variación de 24 h en valor absoluto; con `last` se deduce la apertura. */
  change: number
  /** Variación de 24 h en porcentaje, ya calculada. */
  change_pct: number
  bid: number
  ask: number
  trades: number
  /** ISO 8601 con microsegundos. */
  timestamp?: string
}

export type WireKrakenTickerMessage = {
  channel: 'ticker'
  /** `snapshot` al suscribirse, `update` después. */
  type: 'snapshot' | 'update'
  data: readonly WireKrakenTicker[]
}

export type WireKrakenStatusMessage = {
  channel: 'status' | 'heartbeat'
  type?: string
  data?: unknown
}

export type WireKrakenSubscribeResponse = {
  method: 'subscribe' | 'unsubscribe'
  success: boolean
  error?: string
  result?: { symbol?: string; channel?: string }
}

export type WireKrakenMessage =
  | WireKrakenTickerMessage
  | WireKrakenStatusMessage
  | WireKrakenSubscribeResponse

/** Una entrada del catálogo `AssetPairs`. */
export type WireKrakenAssetPair = {
  /** `XBT/USD`: el nombre del catálogo, que no siempre es el del socket. */
  wsname?: string
  altname?: string
  /** Solo se suscriben los `online`: el resto está retirado o en subasta. */
  status?: string
}
