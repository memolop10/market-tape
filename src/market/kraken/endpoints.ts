/**
 * Las direcciones de Kraken, verificadas contra la API en vivo.
 *
 * Kraken es el respaldo, no la fuente principal: su caudal medido es de unas 12
 * actualizaciones por segundo contra las 265 de Binance. Está aquí por una razón
 * que no tiene que ver con el rendimiento: Binance está bloqueado en varios
 * países —EE. UU. entre ellos— y la conexión sale del navegador de quien abre el
 * enlace, así que sin esto el proyecto se ve roto desde medio mundo.
 */

/**
 * El catálogo de pares. No hay un stream «todo el mercado» como en Binance, así
 * que hay que saber a qué suscribirse antes de suscribirse.
 */
export const REST_ASSET_PAIRS = 'https://api.kraken.com/0/public/AssetPairs'

export const STREAM_URL = 'wss://ws.kraken.com/v2'

/** Moneda de cotización del respaldo: Kraken cotiza contra USD, no contra USDT. */
export const QUOTE_ASSET = 'USD'

/**
 * Los nombres que la v2 del socket llama distinto que el catálogo.
 *
 * `AssetPairs` devuelve `wsname: "XBT/USD"`, que es como Kraken ha llamado
 * siempre a bitcoin, pero la versión 2 del socket lo renombró a `BTC` y rechaza
 * el nombre viejo con «Currency pair not supported». Lo mismo con dogecoin. Son
 * dos líneas y sin ellas faltan justo los dos pares que alguien buscaría
 * primero.
 */
const V2_RENAMES: Record<string, string> = {
  XBT: 'BTC',
  XDG: 'DOGE',
}

/** De `XBT/USD` —lo que dice el catálogo— a `BTC/USD`, lo que entiende el socket. */
export function toStreamSymbol(wsname: string): string {
  const [base, quote] = wsname.split('/')
  return `${V2_RENAMES[base] ?? base}/${quote}`
}

/**
 * Del nombre del socket al del dominio: `BTC/USD` pasa a `BTCUSD`.
 *
 * Sin barra porque el filtro de la tabla compara con `endsWith` contra la moneda
 * de cotización, igual que con Binance. Que las dos fuentes produzcan símbolos
 * de la misma forma es lo que permite que el almacén no sepa de dónde vienen.
 */
export function toDomainSymbol(streamSymbol: string): string {
  return streamSymbol.replace('/', '')
}
