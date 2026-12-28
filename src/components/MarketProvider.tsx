/**
 * Donde React se encuentra con el caudal, y el único sitio.
 *
 * Todo `src/market/` es React-free a propósito —se prueba sin montar nada—, así
 * que hace falta un punto de contacto. Este.
 *
 * La trampa que esta pieza resuelve: `StrictMode` monta, desmonta y vuelve a
 * montar en desarrollo. Si el feed se creara en el cuerpo del componente, eso
 * serían dos sockets abiertos, dos juegos de suscripciones y un caudal
 * duplicado que además falsearía las mediciones de la fase 4. Se crea una vez,
 * en una referencia, y el desmontaje lo cierra de verdad.
 */

import { useEffect, useState, type ReactNode } from 'react'
import { createBinanceTransport } from '@/market/binance/socket'
import { fetchBook } from '@/market/binance/depth'
import { fetchHistory } from '@/market/binance/history'
import { fetchSnapshot } from '@/market/binance/snapshot'
import { QUOTE_ASSET as KRAKEN_QUOTE_ASSET } from '@/market/kraken/endpoints'
import { createKrakenTransport } from '@/market/kraken/socket'
import { createFeed, type Feed } from '@/market/feed'
import { readRenderMode, readStreamCount } from '@/config'
import { MarketContext } from '@/components/marketContext'

export type MarketProviderProps = {
  children: ReactNode
  /**
   * Inyectable para las pruebas y para el modo `?render=full`: un feed con el
   * buffer desactivado entra por aquí sin tocar un solo componente.
   */
  feed?: Feed
}

export function MarketProvider({ children, feed }: MarketProviderProps) {
  // `useState` con función y no `useRef`: el inicializador perezoso corre una
  // sola vez, y leer una referencia durante el render está prohibido —con razón,
  // porque el render puede repetirse y descartarse—.
  const [active] = useState<Feed>(
    () =>
      feed ??
      createFeed({
        // En orden de preferencia. Binance tiene veinte veces más caudal;
        // Kraken existe para que el enlace no se vea roto desde los países donde
        // Binance está bloqueado, EE. UU. incluido.
        sources: [
          {
            transport: createBinanceTransport(),
            fetchSnapshot,
            fetchHistory,
            fetchBook,
            quoteAsset: 'USDT',
            warmTrades: true,
          },
          {
            transport: createKrakenTransport(),
            quoteAsset: KRAKEN_QUOTE_ASSET,
          },
        ],
        // El modo se lee una vez, aquí, y baja como configuración. Ningún
        // componente vuelve a mirar la URL.
        applyMode:
          readRenderMode(window.location.search) === 'full' ? 'immediate' : 'buffered',
        // La perilla del caudal, también de la URL y también leída una sola vez.
        warmStreams: readStreamCount(window.location.search),
      }),
  )

  useEffect(() => {
    void active.start()
    return () => {
      active.stop()
    }
  }, [active])

  return <MarketContext value={active}>{children}</MarketContext>
}
