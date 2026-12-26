/**
 * El estado de la conexión, para la insignia. Fase 3.
 *
 * Esto sí es estado de React normal y no tiene nada de malo: cambia cuando el
 * socket se abre, se cae o se rinde, o sea unas pocas veces por sesión. Meterlo
 * en el almacén externo por simetría sería aplicar la solución del caudal a algo
 * que no lo es.
 *
 * La única sutileza es la frescura: «vivo» depende de cuánto hace que llegó el
 * último mensaje, así que hay un reloj de un segundo mientras la conexión está
 * abierta. Uno solo, aquí, y no uno por componente que quiera saberlo.
 */

import type { ConnectionState } from '@/market/types'

export type UseConnectionState = () => ConnectionState
