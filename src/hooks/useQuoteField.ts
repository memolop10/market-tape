/**
 * La suscripción de una celda a un campo. Fase 1. Es el corazón del proyecto.
 *
 * Tres líneas de `useSyncExternalStore` y tres condiciones que no se pueden
 * romper:
 *
 * 1. `subscribe` tiene que ser estable entre renders —`useCallback` con
 *    `[store, symbol]`—; si cambia de identidad, React se da de baja y se vuelve
 *    a suscribir en cada render, que es más caro que el render que se intentaba
 *    evitar.
 * 2. `getSnapshot` devuelve un número, nunca un objeto. Un objeto nuevo en cada
 *    llamada es el bucle infinito que React denuncia con «getSnapshot should be
 *    cached».
 * 3. Nada de `useEffect` aquí. El precio no es un efecto secundario.
 *
 * Devuelve `undefined` mientras no haya cotización de ese símbolo: la foto REST
 * puede no haber llegado, y pintar un cero sería inventarse un dato.
 */

import type { QuoteField } from '@/components/QuoteCell'
import type { SymbolId } from '@/market/types'

export type UseQuoteField = (
  symbol: SymbolId,
  field: QuoteField,
) => number | undefined

/**
 * Precio actual y anterior, para el parpadeo.
 *
 * Separado de `useQuoteField` porque devuelve dos números y necesita una
 * comparación propia: si devolviera un objeto, volvería el problema del punto 2.
 */
export type UsePriceDirection = (symbol: SymbolId) => 'up' | 'down' | 'flat'
