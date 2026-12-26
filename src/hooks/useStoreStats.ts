/**
 * Las cifras del panel de la fase 4.
 *
 * Se suscribe a `subscribeStats`, que notifica una vez por segundo. Es el único
 * `hook` del proyecto que devuelve un objeto nuevo en cada notificación, y puede
 * permitírselo justo por eso: a 1 Hz, un render de un panel pequeño no compite
 * con nada.
 */

import type { StoreStats } from '@/market/store'

export type UseStoreStats = () => StoreStats
