/**
 * El feed y el almacén, desde React.
 *
 * Viven separados de `MarketProvider` porque un archivo que exporta un
 * componente y un `hook` a la vez rompe el refresco en caliente de Vite, y eso
 * se nota como «a veces hay que recargar», no como un error.
 *
 * Lanzan si no hay proveedor: un almacén indefinido aquí se manifestaría veinte
 * componentes más abajo como una tabla vacía sin explicación.
 */

import { useContext } from 'react'
import { MarketContext } from '@/components/marketContext'
import type { Feed } from '@/market/feed'
import type { QuoteStore } from '@/market/store'

export function useMarketFeed(): Feed {
  const feed = useContext(MarketContext)
  if (!feed) {
    throw new Error('Falta <MarketProvider> por encima de este componente.')
  }
  return feed
}

export function useMarketStore(): QuoteStore {
  return useMarketFeed().store
}
