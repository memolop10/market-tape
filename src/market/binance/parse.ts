/**
 * El parseo del camino caliente. Pendiente de la fase 1.
 *
 * Esta es la función que corre cientos de veces por segundo, así que es la que
 * no puede permitirse ni validación, ni copias intermedias, ni excepciones como
 * control de flujo: un mensaje que no se reconoce devuelve `null` y se tira.
 *
 * `Number()` sobre el texto de Binance, y la variación de 24 h calculada
 * `(c - o) / o` porque `miniTicker` no la manda.
 */

import type { QuotePatch, StreamEvent, Trade } from '@/market/types'
import type { WireMiniTicker, WireTrade } from '@/market/binance/wire'

/**
 * De texto del socket a evento del dominio.
 *
 * Recibe la cadena y no un objeto ya parseado porque el `JSON.parse` es parte
 * del coste que la fase 4 mide: esconderlo arriba falsearía la comparación.
 */
export type ParseMessage = (data: string) => StreamEvent | null

export type PatchFromMiniTicker = (wire: WireMiniTicker) => QuotePatch

export type TradeFromWire = (wire: WireTrade) => Trade
