/**
 * Donde React se encuentra con el caudal, y el único sitio.
 *
 * Todo `src/market/` es React-free a propósito —se prueba sin montar nada—, así
 * que hace falta un punto de contacto. Este.
 *
 * La trampa que esta pieza tiene que resolver: `StrictMode` monta, desmonta y
 * vuelve a montar en desarrollo. Si el feed se creara en el cuerpo del
 * componente, eso serían dos sockets abiertos, dos juegos de suscripciones y un
 * caudal duplicado que además falsearía las mediciones de la fase 4. El feed se
 * crea una vez y el desmontaje real lo cierra.
 *
 * Exporta el contexto junto al proveedor a propósito: el `hook` que lo lee vive
 * en `hooks/useMarketStore.ts` porque mezclar componente y `hook` en el mismo
 * archivo rompe el refresco en caliente, y `exhaustive-deps` no avisa de eso.
 */

import type { ReactNode } from 'react'
import type { Feed } from '@/market/feed'

export type MarketProviderProps = {
  children: ReactNode
  /**
   * Inyectable para las pruebas y para el modo `?render=full`: un feed con el
   * buffer desactivado entra por aquí sin tocar un solo componente.
   */
  feed?: Feed
}
