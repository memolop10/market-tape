/**
 * La historia del símbolo abierto: pedir, cancelar y contar qué pasó.
 *
 * Esto **no** es estado del caudal y por eso vive en React como `useState`
 * normal: cambia cuando una persona abre una fila, no sesenta veces por
 * segundo. La regla del proyecto es esa —dos estados que no se mezclan— y una
 * gráfica que se redibujara con cada precio rompería justo lo que el proyecto
 * afirma.
 *
 * Tres cosas que no son obvias y son el motivo de que esto sea un `hook` y no
 * cuatro líneas dentro del componente:
 *
 * 1. **Se cancela.** Abrir cinco filas seguidas lanza cinco peticiones, y sin
 *    `AbortController` gana la que conteste la última: la gráfica enseñaría
 *    otro símbolo bajo el título correcto.
 * 2. **El fallo es un estado, no un hueco.** Si Binance responde 451 desde el
 *    país de quien mira, la ficha lo dice.
 * 3. **La falta de fuente también.** Con el respaldo de Kraken al mando no hay
 *    historia que pedir, y eso es distinto de que falle.
 *
 * Lo que decide el efecto es solo lo asíncrono. «Cargando» y «esta fuente no
 * sirve historia» se saben **durante el render**, así que se devuelven ahí: un
 * `setState` en el cuerpo del efecto para algo que ya se sabe es un render de
 * más, y la regla `set-state-in-effect` lo caza.
 */

import { useEffect, useState } from 'react'
import { useMarketFeed } from '@/hooks/useMarketStore'
import type { PricePoint, SymbolId } from '@/market/types'

export type PriceHistory =
  | { status: 'loading' }
  | { status: 'ready'; points: readonly PricePoint[] }
  /** La fuente activa no sirve historia. No es un error: es el respaldo. */
  | { status: 'unsupported' }
  | { status: 'failed' }

/**
 * Constantes y no objetos nuevos: quien las reciba puede compararlas por
 * identidad sin que un render las haga parecer distintas.
 */
const LOADING: PriceHistory = { status: 'loading' }
const UNSUPPORTED: PriceHistory = { status: 'unsupported' }
const FAILED: PriceHistory = { status: 'failed' }

export function usePriceHistory(symbol: SymbolId | null): PriceHistory {
  const feed = useMarketFeed()
  const fetchHistory = symbol === null ? null : feed.getHistoryFetcher()

  /** Solo el resultado de la petición; `null` mientras no haya llegado. */
  const [result, setResult] = useState<PriceHistory | null>(null)

  // Al cambiar de símbolo, lo traído deja de valer en ese mismo render. Es la
  // forma que React recomienda para «este estado se queda obsoleto cuando
  // cambia aquello», y la misma que usa la pantalla con la fuente: en un efecto
  // se pintaría un cuadro con la gráfica del par anterior bajo el título nuevo.
  const [known, setKnown] = useState(symbol)
  if (known !== symbol) {
    setKnown(symbol)
    setResult(null)
  }

  useEffect(() => {
    if (symbol === null || !fetchHistory) return

    const controller = new AbortController()

    fetchHistory(symbol, { signal: controller.signal })
      .then((points) => {
        if (!controller.signal.aborted) setResult({ status: 'ready', points })
      })
      .catch(() => {
        // Cancelar no es fallar: al cerrar la ficha o cambiar de fila, el
        // `catch` de la petición abandonada pintaría un error sobre la nueva.
        if (!controller.signal.aborted) setResult(FAILED)
      })

    return () => controller.abort()
  }, [fetchHistory, symbol])

  if (!fetchHistory) return UNSUPPORTED
  return result ?? LOADING
}
