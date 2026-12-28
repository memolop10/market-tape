/**
 * Las perillas del proyecto, en un sitio y con su porqué.
 *
 * Están aquí y no repartidas por el código porque la fase 4 las mueve para
 * medir: un número mágico dentro de un componente no se puede comparar consigo
 * mismo.
 */

/**
 * Alto de fila en píxeles.
 *
 * Fijo a propósito: con alto fijo, saber qué filas se ven es una división y un
 * `translateY`. Con alto variable haría falta medir cada fila, que es justo la
 * razón por la que existen las librerías de virtualización que aquí sobran.
 */
export const ROW_HEIGHT = 28

/**
 * Filas de más que se pintan por arriba y por abajo del hueco visible.
 *
 * Sin margen, un scroll rápido enseña blanco durante un cuadro; con demasiado,
 * se paga render de filas que nadie ve. Tres es lo que suele bastar a 60 Hz.
 */
export const OVERSCAN_ROWS = 3

/**
 * Cuántos pares líquidos se suscriben al arrancar.
 *
 * Son dos streams por par —`@trade` y `@bookTicker`—, así que 200 son 400
 * suscripciones, lejos del tope de 1.024 por conexión. Medido con el sondeo:
 * 200 `@bookTicker` dan 944 mensajes por segundo y 200 `@trade` unos 130.
 */
export const WARM_STREAMS = 200

/**
 * Tope de pares que la URL puede pedir.
 *
 * Son dos streams por par y Binance admite 1.024 por conexión —el número vive
 * en `binance/endpoints.ts`, que es de quien es; aquí solo está la mitad y el
 * porqué, para que `config.ts` no tenga que saber de Binance—.
 */
const MAX_WARM_STREAMS = 512

/** El parámetro que la mueve: `?streams=50`. */
export const STREAM_COUNT_PARAM = 'streams'

/**
 * Cuántos pares calentar, leído de la URL.
 *
 * Existe para poder medir. La comparación contra `?render=full` es binaria si
 * el caudal no se puede mover: a 1.400 mensajes por segundo el modo ingenuo no
 * se degrada, deja la pestaña sin responder, y de ahí no sale una tabla de
 * antes y después sino una anécdota. Con `?streams=50` se mide el mismo modo a
 * un caudal que todavía respira.
 *
 * Se acota entre 0 y el tope de Binance: un `?streams=99999` pediría más
 * suscripciones de las que la conexión admite y el socket cerraría, que es
 * exactamente lo que no puede provocar un parámetro de la URL.
 */
export function readStreamCount(search: string): number {
  const raw = new URLSearchParams(search).get(STREAM_COUNT_PARAM)
  if (raw === null) return WARM_STREAMS
  const value = Number(raw)
  if (!Number.isFinite(value) || value < 0) return WARM_STREAMS
  // Dos streams por par, así que el tope de pares es la mitad del de streams.
  return Math.min(Math.floor(value), MAX_WARM_STREAMS)
}

/** Presupuesto por cuadro a 60 Hz. La fase 4 mide contra esto, no contra «rápido». */
export const FRAME_BUDGET_MS = 16

/**
 * Cuánto dura el parpadeo de una celda al cambiar de precio.
 *
 * Más largo y los parpadeos se solapan con el mercado movido, y la tabla pasa de
 * informar a marear. `prefers-reduced-motion` lo apaga entero; el color se
 * queda, porque el color es el dato.
 */
export const FLASH_MS = 400

/** Cuántas operaciones guarda la cinta de la fila abierta. */
export const TRADE_HISTORY = 50

/**
 * El modo de pintado, que viene de la URL.
 *
 * `full` es la versión de fuerza bruta conservada para poder enseñar el antes en
 * vivo, y apaga las dos decisiones del proyecto a la vez: un render del árbol
 * por mensaje **y** la tabla entera en el DOM. Apagar solo una no demuestra
 * nada, y está medido: con la ventana visible puesta, renderizar 29 filas ciento
 * veintiocho veces por segundo no le cuesta nada a una máquina de hoy. No es
 * código muerto: es la prueba.
 */
export type RenderMode = 'tuned' | 'full'

export const DEFAULT_RENDER_MODE: RenderMode = 'tuned'

/** El parámetro que lo cambia: `?render=full`. */
export const RENDER_MODE_PARAM = 'render'

/**
 * Lee el modo de la URL.
 *
 * Recibe la cadena de consulta en vez de leer `location` por su cuenta: así se
 * prueba sin navegador, y así el modo se lee **una vez al arrancar** y se pasa
 * hacia abajo. Un componente que consultara `location` cada vez que renderiza
 * ataría el modo al navegador y lo volvería imposible de inyectar en una prueba.
 *
 * Cualquier valor que no sea `full` cae en el modo normal, incluido uno escrito
 * mal: un `?render=ful` no puede dejar la pantalla sin pintar.
 */
export function readRenderMode(search: string): RenderMode {
  const value = new URLSearchParams(search).get(RENDER_MODE_PARAM)
  return value === 'full' ? 'full' : DEFAULT_RENDER_MODE
}

/**
 * Las monedas de cotización que ofrece el filtro.
 *
 * No es una lista inventada: son las que de verdad tienen pares en Binance, y
 * están aquí en vez de deducirse del universo porque la foto trae 3.162
 * símbolos y recorrerlos para sacar los sufijos daría la misma lista con más
 * trabajo y con el riesgo de colar un sufijo falso —«BTC» es moneda de
 * cotización, pero «BTCUSDT» no acaba en «BTC»—.
 *
 * `USD` está por Kraken: el respaldo cotiza contra dólar, no contra USDT.
 */
export const QUOTE_ASSETS = ['USDT', 'USD', 'USDC', 'FDUSD', 'BTC', 'ETH', 'BNB', 'EUR', 'TRY'] as const

/**
 * Pasados estos milisegundos sin un solo mensaje, el dato deja de ser «vivo».
 *
 * `!miniTicker@arr` llega una vez por segundo incluso con el mercado quieto, así
 * que tres segundos de silencio ya son una anomalía y no una pausa. Es lo que
 * distingue «conectado» de «llegando datos», que no son lo mismo y la interfaz
 * no puede confundir.
 */
export const STALE_AFTER_MS = 3_000
