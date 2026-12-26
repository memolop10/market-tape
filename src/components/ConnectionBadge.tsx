/**
 * El estado de la conexión. Fase 3.
 *
 * Es el componente que sostiene uno de los criterios del proyecto: la interfaz
 * nunca miente sobre la frescura del dato. Por eso distingue cuatro cosas y no
 * dos, porque «conectado» y «llegando datos» no son lo mismo:
 *
 * - conectando, la primera vez;
 * - vivo, con mensajes recientes;
 * - **mudo**: el socket sigue abierto y hace más de tres segundos que no llega
 *   nada. `!miniTicker@arr` llega una vez por segundo incluso con el mercado
 *   quieto, así que ese silencio es una anomalía y lo que se ve es una foto
 *   vieja;
 * - caído, con la cuenta atrás del próximo intento.
 *
 * El cambio se anuncia con `aria-live="polite"`: enterarse de que los precios
 * dejaron de llegar no puede depender de ver un punto de color.
 */

import type { ConnectionState } from '@/market/types'

export type ConnectionBadgeProps = {
  state: ConnectionState
  /**
   * Ahora, en ms. Entra por props en vez de leerse aquí porque la insignia
   * necesita comparar contra `lastMessageAt` y un reloj propio dentro del
   * componente sería un render por tic para todo el mundo.
   */
  now: number
}
