/**
 * El almacén externo. Es el proyecto.
 *
 * Tres reglas que no se negocian, porque son las que hacen que esto funcione:
 *
 * 1. **Suscripción por clave.** Cuando llega el precio de BTCUSDT se notifica a
 *    quien escucha BTCUSDT y a nadie más. Un almacén con un solo listener global
 *    sería Redux otra vez y la tabla entera renderizaría por cada precio.
 * 2. **Las referencias cambian cuando el dato cambia, y solo entonces.**
 *    `useSyncExternalStore` compara por identidad en cada render: un objeto
 *    nuevo en cada llamada es un bucle infinito que React denuncia, y un objeto
 *    mutado en su sitio es un componente que no se entera de nada. Por eso aquí
 *    cada cotización que cambia se **sustituye** por una nueva, y la que no
 *    cambia se queda como está.
 * 3. **Nada aquí importa React.** El almacén se prueba sin montar un
 *    componente, que es justo por lo que se escribe a mano.
 */

import { TRADE_HISTORY } from '@/config'
import { createFrameMeter, type FrameStats } from '@/metrics/frameMeter'
import type { BufferedUpdates } from '@/market/buffer'
import { buildIndex } from '@/market/sort'
import type { Filter, Quote, Sort, SymbolId, Trade } from '@/market/types'
import type { Unsubscribe } from '@/market/transport'

/** Lo que hay que poder enseñar para que «rendimiento» deje de ser una palabra. */
export type StoreStats = FrameStats & {
  /** Símbolos en el almacén y símbolos que pasan el filtro. */
  symbolCount: number
  visibleCount: number
}

export type QuoteStore = {
  /**
   * Siembra el almacén con la foto REST.
   *
   * También la usa el resync de la fase 3, así que tiene que poder llegar con
   * el stream ya corriendo y no pisar un precio más nuevo con uno más viejo:
   * manda `updatedAt`, no el orden de llegada.
   */
  hydrate(quotes: readonly Quote[]): void

  /**
   * Aplica un cuadro entero de cambios. La llama el vaciado del buffer y nadie
   * más: es el único punto de entrada del caudal.
   */
  applyUpdates(updates: BufferedUpdates): void

  getQuote(symbol: SymbolId): Quote | undefined
  subscribeQuote(symbol: SymbolId, listener: () => void): Unsubscribe

  /** Los símbolos visibles, ya filtrados y ordenados. */
  getIndex(): readonly SymbolId[]
  subscribeIndex(listener: () => void): Unsubscribe

  /**
   * Un contador que sube con cada lote aplicado, sin decir qué cambió.
   *
   * Existe para una sola cosa, y conviene decirlo aquí para que nadie la use
   * por comodidad: es la palanca del modo de fuerza bruta de `?render=full`.
   * Suscribirse a esto es justo lo que el proyecto evita —enterarse de todo en
   * vez de enterarse de lo tuyo—, y por eso el «antes» que se enseña en vivo
   * no es un tablero distinto sino este mismo con otra suscripción.
   *
   * Es un número y no un objeto porque `useSyncExternalStore` lo compara con
   * `Object.is`. En el modo normal no se suscribe nadie, así que el coste es
   * mirar si un conjunto vacío tiene elementos, una vez por cuadro.
   */
  getVersion(): number
  subscribeAnyChange(listener: () => void): Unsubscribe

  /** Las últimas operaciones del símbolo, en el orden en que llegaron. */
  getTrades(symbol: SymbolId): readonly Trade[]
  subscribeTrades(symbol: SymbolId, listener: () => void): Unsubscribe

  getSort(): Sort
  setSort(sort: Sort): void
  getFilter(): Filter
  setFilter(filter: Filter): void

  /**
   * Las cifras de la fase 4. Notifica **como mucho una vez por segundo**, no por
   * cuadro: un panel suscrito a esto no puede ser la causa de sesenta renders.
   */
  getStats(): StoreStats
  subscribeStats(listener: () => void): Unsubscribe
}

export type CreateQuoteStore = (initial?: {
  sort?: Sort
  filter?: Filter
  /** Reloj inyectable: las pruebas de las cifras no dependen de la máquina. */
  now?: () => number
}) => QuoteStore

/**
 * Por defecto, lo más líquido primero. Es la vista con la que se abre una cinta
 * de mercado, y además es la que más castiga al almacén: ordenar por volumen
 * reordena con cada paquete.
 */
const DEFAULT_SORT: Sort = { key: 'quoteVolume', direction: 'desc' }

/**
 * Por defecto, solo pares contra USDT. No es una preferencia: es corrección.
 *
 * `quoteVolume` está en la moneda de cotización, así que ordenar los 3.162
 * símbolos juntos compara rupias con dólares. Con la tabla sin filtrar, las
 * primeras filas eran TONIDR y BTCIDR —894 millones de rupias son unos 55.000
 * dólares— por delante de BTCUSDT. Son 741 pares, los que de verdad cotizan, y
 * además son los que mueven mensajes: la perilla del caudal se suscribe a los
 * más líquidos del índice, así que sin este filtro abría streams `@trade` de
 * pares que operan una vez cada varios minutos.
 */
const DEFAULT_FILTER: Filter = { query: '', quoteAsset: 'USDT' }

/**
 * Las dos respuestas vacías son constantes compartidas, no literales.
 *
 * Devolver `[]` recién creado en cada llamada haría que `getSnapshot` entregara
 * una referencia distinta cada vez y React entraría en el bucle que avisa con
 * «getSnapshot should be cached». Es el error más fácil de cometer aquí y el más
 * difícil de ver leyendo el código.
 */
const EMPTY_INDEX: readonly SymbolId[] = Object.freeze([])
const EMPTY_TRADES: readonly Trade[] = Object.freeze([])

const STATS_INTERVAL_MS = 1_000

export const createQuoteStore: CreateQuoteStore = (initial) => {
  const now = initial?.now ?? (() => performance.now())
  const meter = createFrameMeter({ now })

  const quotes = new Map<SymbolId, Quote>()
  const trades = new Map<SymbolId, Trade[]>()

  const quoteListeners = new Map<SymbolId, Set<() => void>>()
  const tradeListeners = new Map<SymbolId, Set<() => void>>()
  const indexListeners = new Set<() => void>()
  const statsListeners = new Set<() => void>()
  const anyListeners = new Set<() => void>()

  let sort: Sort = initial?.sort ?? DEFAULT_SORT
  let filter: Filter = initial?.filter ?? DEFAULT_FILTER
  let index: readonly SymbolId[] = EMPTY_INDEX
  let lastStatsNotice = Number.NEGATIVE_INFINITY
  let version = 0

  function subscribeTo(
    registry: Map<SymbolId, Set<() => void>>,
    symbol: SymbolId,
    listener: () => void,
  ): Unsubscribe {
    let listeners = registry.get(symbol)
    if (!listeners) {
      listeners = new Set()
      registry.set(symbol, listeners)
    }
    listeners.add(listener)

    return () => {
      listeners.delete(listener)
      // El conjunto vacío se borra: con tres mil símbolos y una tabla que
      // desplaza filas sin parar, dejar los conjuntos muertos sería un mapa que
      // solo crece durante toda la sesión.
      if (listeners.size === 0) registry.delete(symbol)
    }
  }

  function notify(listeners: Set<() => void> | undefined) {
    if (!listeners) return
    for (const listener of listeners) listener()
  }

  function rebuildIndex(): boolean {
    const next = buildIndex({ quotes, sort, filter, previous: index })
    if (next === index) return false
    index = next
    return true
  }

  function maybeNotifyStats() {
    if (statsListeners.size === 0) return
    const moment = now()
    if (moment - lastStatsNotice < STATS_INTERVAL_MS) return
    lastStatsNotice = moment
    notify(statsListeners)
  }

  return {
    hydrate(incoming) {
      let added = false

      for (const quote of incoming) {
        const current = quotes.get(quote.symbol)
        if (!current) {
          quotes.set(quote.symbol, quote)
          added = true
          continue
        }
        // La foto puede llegar con el stream ya corriendo: durante el resync de
        // la fase 3 el socket vuelve antes de que termine la petición. Si la
        // cotización que ya hay es más nueva, la foto no tiene nada que aportar.
        if (quote.updatedAt <= current.updatedAt) continue
        quotes.set(quote.symbol, { ...quote, previous: current.last })
        notify(quoteListeners.get(quote.symbol))
      }

      if (rebuildIndex() || added) notify(indexListeners)
    },

    applyUpdates(updates) {
      meter.recordMessages(updates.received)

      meter.measureFlush(() => {
        const touched: SymbolId[] = []

        for (const [symbol, patch] of updates.patches) {
          const current = quotes.get(symbol)
          // El stream manda símbolos que no están en la foto: de los 3.779 que
          // trae Binance, 612 llegan a cero y se descartan, y cualquiera puede
          // revivir. Se ignoran hasta el siguiente resync en vez de inventar una
          // cotización a medias con la que la tabla pintaría huecos.
          if (!current) continue

          const last = patch.last ?? current.last
          const open = patch.open ?? current.open
          const high = patch.high ?? current.high
          const low = patch.low ?? current.low
          const volume = patch.volume ?? current.volume
          const quoteVolume = patch.quoteVolume ?? current.quoteVolume
          const bid = patch.bid ?? current.bid
          const ask = patch.ask ?? current.ask

          // Si nada cambió de verdad, no se sustituye el objeto y no se notifica.
          // Pasa más de lo que parece: `!miniTicker@arr` reenvía cada segundo
          // símbolos que no se han movido.
          if (
            last === current.last &&
            open === current.open &&
            high === current.high &&
            low === current.low &&
            volume === current.volume &&
            quoteVolume === current.quoteVolume &&
            bid === current.bid &&
            ask === current.ask
          ) {
            continue
          }

          quotes.set(symbol, {
            symbol,
            last,
            open,
            high,
            low,
            volume,
            quoteVolume,
            bid,
            ask,
            // El anterior solo se mueve cuando el precio se mueve: si cambiara
            // con una actualización de volumen, la celda parpadearía sin que el
            // precio hubiera cambiado.
            previous: last === current.last ? current.previous : current.last,
            // La mayor de las dos, no la del parche. Un parche de `@bookTicker`
            // llega sin hora —cero—, y escribirla tal cual haría retroceder el
            // reloj de la cotización: el resync siguiente la vería más vieja de
            // lo que es y pisaría con la foto un precio que ya era más nuevo.
            updatedAt:
              patch.updatedAt > current.updatedAt ? patch.updatedAt : current.updatedAt,
          })
          touched.push(symbol)
        }

        for (const trade of updates.trades) {
          let history = trades.get(trade.symbol)
          if (!history) {
            history = []
            trades.set(trade.symbol, history)
          }
          history.push(trade)
          if (history.length > TRADE_HISTORY) {
            history.splice(0, history.length - TRADE_HISTORY)
          }
        }

        // El orden se recalcula **antes** de notificar los precios. Al revés, la
        // tabla pintaría un cuadro con las filas viejas y los precios nuevos.
        // Ordenar por símbolo es el único caso que puede saltárselo: el orden
        // alfabético no cambia porque cambie un precio, y aquí nunca se añaden
        // símbolos.
        const indexChanged = sort.key === 'symbol' ? false : rebuildIndex()
        if (indexChanged) notify(indexListeners)

        for (const symbol of touched) notify(quoteListeners.get(symbol))

        // Un solo aviso por símbolo aunque el cuadro traiga diez operaciones
        // suyas: la cinta lee el array entero de todas formas.
        const tradedSymbols = new Set(updates.trades.map((trade) => trade.symbol))
        for (const symbol of tradedSymbols) notify(tradeListeners.get(symbol))
      })

      // Fuera de `measureFlush` a propósito. Esto dispara el render de la
      // versión ingenua, y meterlo dentro del cronómetro cargaría ese render en
      // la cuenta del vaciado: el modo de fuerza bruta saldría peor por partida
      // doble y la comparación dejaría de ser limpia.
      version++
      notify(anyListeners)

      maybeNotifyStats()
    },

    getQuote(symbol) {
      return quotes.get(symbol)
    },

    subscribeQuote(symbol, listener) {
      return subscribeTo(quoteListeners, symbol, listener)
    },

    getIndex() {
      return index
    },

    subscribeIndex(listener) {
      indexListeners.add(listener)
      return () => {
        indexListeners.delete(listener)
      }
    },

    getVersion() {
      return version
    },

    subscribeAnyChange(listener) {
      anyListeners.add(listener)
      return () => {
        anyListeners.delete(listener)
      }
    },

    getTrades(symbol) {
      return trades.get(symbol) ?? EMPTY_TRADES
    },

    subscribeTrades(symbol, listener) {
      return subscribeTo(tradeListeners, symbol, listener)
    },

    getSort() {
      return sort
    },

    setSort(next) {
      if (next.key === sort.key && next.direction === sort.direction) return
      sort = next
      // Se reconstruye en el momento y no en el próximo precio: un sábado con el
      // mercado quieto, pulsar una columna tiene que responder igual.
      if (rebuildIndex()) notify(indexListeners)
    },

    getFilter() {
      return filter
    },

    setFilter(next) {
      // Se normaliza aquí, en la frontera, y no en el camino caliente: esto
      // ocurre cuando alguien escribe, unas pocas veces por minuto.
      const normalized: Filter = {
        query: next.query.trim().toUpperCase(),
        quoteAsset: next.quoteAsset?.trim().toUpperCase() || null,
      }
      if (
        normalized.query === filter.query &&
        normalized.quoteAsset === filter.quoteAsset
      ) {
        return
      }
      filter = normalized
      if (rebuildIndex()) notify(indexListeners)
    },

    getStats() {
      return {
        ...meter.stats(),
        symbolCount: quotes.size,
        visibleCount: index.length,
      }
    },

    subscribeStats(listener) {
      statsListeners.add(listener)
      return () => {
        statsListeners.delete(listener)
      }
    },
  }
}
