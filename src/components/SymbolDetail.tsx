/**
 * La ficha del instrumento, al abrir una fila. Fase 5, con una pieza en la 1.
 *
 * Lo que de verdad hace, además de enseñar datos: **pide y suelta
 * suscripciones**. Al abrirse añade `@trade` y `@depth@100ms` de su símbolo; al
 * cerrarse las quita. Si no las quitara, abrir veinte filas a lo largo de una
 * sesión dejaría veinte streams colgando y el tope de Binance son 1.024 por
 * conexión: el fallo aparecería media hora después, lejos de su causa.
 *
 * El panel se cierra con Escape y devuelve el foco a la fila que lo abrió.
 */

import type { SymbolId } from '@/market/types'

export type SymbolDetailProps = {
  symbol: SymbolId
  onClose: () => void
}
