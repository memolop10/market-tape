/**
 * El contexto, en su propio archivo.
 *
 * No está junto al proveedor porque un archivo que exporta un componente y un
 * contexto a la vez rompe el refresco en caliente de Vite: al guardar, React
 * crea un contexto nuevo, los consumidores quedan colgados del viejo y la
 * pantalla se queda a medias sin un solo error en la consola. Es el mismo motivo
 * por el que los `hooks` viven en `hooks/`.
 */

import { createContext } from 'react'
import type { Feed } from '@/market/feed'

export const MarketContext = createContext<Feed | null>(null)
