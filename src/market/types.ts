/**
 * El dominio del caudal: lo que ve la interfaz.
 *
 * Lo que llega por el cable vive en `binance/wire.ts` y no sale de ahí. La
 * frontera importa: es el único sitio donde el texto de Binance se convierte en
 * número, y hacerlo dos veces —o hacerlo tarde, en la celda— es exactamente el
 * coste por cuadro que este proyecto existe para evitar.
 */

/** Símbolo tal y como lo nombra Binance, en mayúsculas: `BTCUSDT`. */
export type SymbolId = string

/**
 * El estado completo de un instrumento, ya en números.
 *
 * No guarda la variación de 24 h: se deriva de `last` y `open`. `miniTicker` no
 * la manda —no existe la clave `P`— y guardar un campo calculado obligaría a
 * recalcularlo en cada parche para que no se desincronice.
 */
export type Quote = {
  symbol: SymbolId
  last: number
  /** Apertura de la ventana móvil de 24 h, el otro término de la variación. */
  open: number
  high: number
  low: number
  /** Volumen en la moneda base. */
  volume: number
  /** Volumen en moneda de cotización: es por lo que se ordena la tabla. */
  quoteVolume: number
  /**
   * Mejor compra y mejor venta del libro, lo alto de la escalera.
   *
   * Vienen de `<símbolo>@bookTicker` en Binance y del propio ticker en Kraken,
   * y cero significa «todavía no se sabe»: la foto REST los trae, pero un par
   * sin libro los deja en cero y la celda pinta un guion en vez de inventar un
   * spread del 100 %.
   */
  bid: number
  ask: number
  /**
   * El precio anterior, solo para el parpadeo de la celda.
   *
   * Lo guarda el almacén porque ahí ya está a mano. Si lo recordara la celda,
   * necesitaría un render para enterarse del precio nuevo y otro para comparar.
   */
  previous: number
  /** Hora del evento que dejó esta cotización, en ms. Decide la frescura. */
  updatedAt: number
}

/**
 * Lo que un mensaje cambia de una cotización, no la cotización entera.
 *
 * `@trade` solo trae precio y hora; `!miniTicker@arr` trae el resto. Por eso
 * todo es opcional menos el símbolo: el almacén funde el parche sobre lo que ya
 * tenía de la foto REST.
 */
export type QuotePatch = {
  symbol: SymbolId
  last?: number
  open?: number
  high?: number
  low?: number
  volume?: number
  quoteVolume?: number
  bid?: number
  ask?: number
  /**
   * Hora del dato, en ms.
   *
   * `@bookTicker` no manda ninguna, y ahí va **cero** en vez de la hora de
   * llegada: el reloj del navegador puede ir por delante del de Binance, y un
   * parche de libro con hora local adelantada haría que el almacén descartara
   * los precios que llegaran después con la hora del servidor. Cero no retrasa
   * nada porque tanto el buffer como el almacén se quedan con la mayor.
   */
  updatedAt: number
}

/**
 * Un punto de la historia de un símbolo, para la gráfica de la ficha.
 *
 * Viene del REST, no del stream. El almacén guarda **el último** precio de cada
 * símbolo, no una serie: acumular una por los 3.167 símbolos sería memoria y
 * trabajo por mensaje para dibujar uno. La historia se pide cuando alguien abre
 * una fila y vive en React como lo que es, estado de interfaz.
 */
export type PricePoint = {
  /** Hora de apertura de la vela, en ms. */
  at: number
  /** Precio de cierre de esa vela: el que se dibuja. */
  price: number
}

/** Una operación individual, para la cinta de la fila abierta. */
export type Trade = {
  /**
   * El identificador que manda Binance (`t`).
   *
   * Está aquí por una razón concreta y medida: es la clave de la lista en React.
   * Componer una clave con hora, precio y cantidad parece suficiente y no lo es
   * —ETHUSDT cruza varias operaciones idénticas en el mismo milisegundo—, y con
   * claves repetidas React deja de reconciliar la lista y **acumula nodos**: la
   * cinta llegó a tener 1.003 `<li>` en el DOM para cincuenta operaciones.
   */
  id: number
  symbol: SymbolId
  price: number
  quantity: number
  /** Hora de la operación, no del evento: Binance manda las dos y no coinciden. */
  tradedAt: number
  /**
   * `true` si quien compró estaba en el libro, es decir, si la agresión fue de
   * venta. Es lo que pinta la operación de rojo o de verde.
   */
  buyerIsMaker: boolean
}

/** Un escalón del libro: a qué precio y cuánto hay. */
export type BookLevel = {
  price: number
  quantity: number
}

/**
 * Lo que cambió del libro en un mensaje de `@depth@100ms`.
 *
 * Es **diferencial**, y ahí está toda la dificultad: un escalón con cantidad
 * cero no es un escalón vacío, es un escalón que desaparece, y los
 * identificadores `firstId`/`lastId` son los que permiten saber si el mensaje
 * encaja con lo que ya se tenía o si se perdió un tramo por el camino.
 */
export type DepthUpdate = {
  symbol: SymbolId
  /** `U`: primer identificador de actualización que trae el mensaje. */
  firstId: number
  /** `u`: el último. */
  lastId: number
  bids: BookLevel[]
  asks: BookLevel[]
}

/** El libro listo para pintar: los mejores escalones de cada lado, ordenados. */
export type OrderBook = {
  symbol: SymbolId
  /** De mayor a menor: la mejor compra primero. */
  bids: readonly BookLevel[]
  /** De menor a mayor: la mejor venta primero. */
  asks: readonly BookLevel[]
}

/** Lo que un mensaje del stream resulta ser, ya clasificado. */
export type StreamEvent =
  | { type: 'quotes'; patches: QuotePatch[] }
  | { type: 'trade'; trade: Trade }
  /**
   * Un cambio del libro, para la escalera de la ficha.
   *
   * No pasa por el buffer de parches: los parches se funden por símbolo y un
   * libro diferencial no se puede fundir sin aplicarlo, porque cada mensaje
   * depende del anterior.
   */
  | { type: 'depth'; update: DepthUpdate }
  /**
   * Cotizaciones completas, no parches.
   *
   * Existe porque Kraken manda la foto por el propio socket al suscribirse, en
   * vez de obligar a pedirla por REST como Binance. El feed la siembra en el
   * almacén en lugar de fundirla en el buffer: un parche de un símbolo que el
   * almacén no conoce se tira, así que la foto tiene que llegar por otra puerta.
   */
  | { type: 'snapshot'; quotes: Quote[] }
  /** Respuesta a un `SUBSCRIBE`: no es dato, pero confirma que el lote entró. */
  | { type: 'control'; subscriptions?: readonly string[] }

/** De dónde vienen los precios. Kraken entra en la fase 3, como respaldo. */
export type FeedSource = 'binance' | 'kraken'

export type ConnectionPhase =
  | 'connecting'
  /** Hay stream y llegan mensajes. */
  | 'live'
  /** Se cayó y la espera creciente está en marcha. */
  | 'reconnecting'
  /** Se agotaron los intentos o el país bloquea la fuente. */
  | 'offline'

/**
 * Lo que la interfaz necesita para no mentir sobre la frescura del dato.
 *
 * `lastMessageAt` es el campo que de verdad importa: un stream «conectado» que
 * lleva treinta segundos mudo enseña precios viejos, y eso hay que decirlo.
 */
export type ConnectionState = {
  phase: ConnectionPhase
  source: FeedSource
  lastMessageAt: number | null
  /** Intento en curso de la espera creciente; 0 cuando la conexión está sana. */
  attempt: number
  /** Cuándo toca el próximo intento, para poder contarlo en pantalla. */
  retryAt: number | null
}

export type SortKey = 'symbol' | 'last' | 'changePercent' | 'quoteVolume'

export type SortDirection = 'asc' | 'desc'

export type Sort = {
  key: SortKey
  direction: SortDirection
}

/**
 * Lo que la persona escribió en el filtro, ya normalizado.
 *
 * Vive aquí y no en React porque el índice ordenado se recalcula dentro del
 * mismo vaciado del buffer, y necesita el filtro en ese momento.
 */
export type Filter = {
  /** Texto en mayúsculas, sin espacios: se compara contra el símbolo. */
  query: string
  /** Solo pares contra esta moneda de cotización. `null` = todos. */
  quoteAsset: string | null
}
