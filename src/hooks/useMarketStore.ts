/**
 * El almacén, desde React. Fase 1.
 *
 * Vive separado de `MarketProvider` porque un archivo que exporta un componente
 * y un `hook` a la vez rompe el refresco en caliente de Vite, y eso se nota como
 * «a veces hay que recargar», no como un error.
 *
 * Lanza si no hay proveedor: un almacén indefinido aquí se manifestaría veinte
 * componentes más abajo como una tabla vacía sin explicación.
 */

import type { QuoteStore } from '@/market/store'

export type UseMarketStore = () => QuoteStore
