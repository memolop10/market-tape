/**
 * Las métricas del navegador, para que el número no sea solo nuestro.
 *
 * `frameMeter.ts` mide por dentro —cuánto tarda un vaciado— y eso lo puede
 * maquillar cualquiera. Esto lo mide el navegador, con la misma vara que usa
 * Google, y es lo que hace la afirmación comprobable desde fuera.
 *
 * Tres de las cinco, y las otras dos no por descuido:
 *
 * - **INP** es la métrica de este proyecto. Mide cuánto tarda la interfaz en
 *   responder a un clic o a una tecla, y aquí se pulsa mientras entran cientos
 *   de precios por segundo. Si la tormenta de renders existe, sale aquí.
 * - **CLS** porque una tabla virtualizada mal hecha salta: si el espaciador
 *   miente sobre el alto total, el contenido se mueve bajo el cursor.
 * - **LCP** porque la foto inicial son 1,9 MB y hay que saber cuánto tarda en
 *   verse algo.
 *
 * FCP y TTFB se quedan fuera: son de red y de servidor, y aquí no hay servidor.
 */

import { onCLS, onINP, onLCP, type Metric } from 'web-vitals'

export type VitalsReporter = (metric: Metric) => void

/**
 * Arranca la medición.
 *
 * Recibe a dónde van los resultados en vez de decidirlo: en desarrollo van a la
 * consola, en el panel de la fase 4 van a la pantalla, y en una prueba van a un
 * espía. Si esto escribiera en la consola por su cuenta, no habría forma de
 * enseñarlo en el panel sin duplicarlo.
 *
 * Se llama una vez, al arrancar. Llamarla dos veces registraría dos veces cada
 * observador del navegador y el panel contaría doble.
 */
export function startVitals(report: VitalsReporter): void {
  onINP(report)
  onCLS(report)
  onLCP(report)
}
