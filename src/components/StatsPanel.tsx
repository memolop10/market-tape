/**
 * Las cifras: mensajes por segundo, vaciados y tiempo por cuadro. Fase 4.
 *
 * Es lo que convierte «optimización de rendimiento» en un número que alguien
 * puede mirar. Y es, a la vez, el componente con más posibilidades de arruinar
 * lo que mide: un panel suscrito al caudal renderizaría sesenta veces por
 * segundo y se convertiría en parte del coste.
 *
 * Por eso `subscribeStats` notifica una vez por segundo. El peor vaciado del
 * último segundo se enseña además de la media, porque la media esconde
 * exactamente los tirones que se quieren ver.
 */

import type { ApplyMode } from '@/market/feed'

export type StatsPanelProps = {
  /** Qué modo se está midiendo, para que la comparación sea legible. */
  mode: ApplyMode
}
