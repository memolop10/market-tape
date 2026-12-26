/**
 * La cinta: las últimas operaciones del símbolo abierto. Fase 5.
 *
 * Es el único sitio donde el caudal se enseña como secuencia y no como estado,
 * así que es el único que no puede coalescer: en la tabla, dos precios en el
 * mismo cuadro son uno —el último—, pero aquí son dos líneas. Por eso el buffer
 * encola las operaciones en vez de pisarlas, y por eso la lista está acotada a
 * `TRADE_HISTORY`: sin tope, media hora con BTCUSDT abierto son cientos de miles
 * de nodos.
 *
 * Sin animación de entrada. A quince operaciones por segundo, animar la llegada
 * convierte una lectura en un parpadeo continuo.
 */

import type { SymbolId } from '@/market/types'

export type TradeTapeProps = {
  symbol: SymbolId
}
