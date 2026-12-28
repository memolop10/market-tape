/**
 * Formateo de precios, variaciones y volúmenes.
 *
 * El detalle que importa: los formateadores se crean una vez y se guardan.
 * `new Intl.NumberFormat(...)` dentro de una celda parece inocente y es de las
 * operaciones más caras que se pueden meter en el camino de pintado —construye
 * las reglas del idioma cada vez—, así que a sesenta cuadros por segundo por
 * catorce filas visibles sería el coste principal de la tabla.
 */

const LOCALE = 'es-MX'

const cache = new Map<number, Intl.NumberFormat>()

function formatter(decimals: number): Intl.NumberFormat {
  let found = cache.get(decimals)
  if (!found) {
    found = new Intl.NumberFormat(LOCALE, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
    cache.set(decimals, found)
  }
  return found
}

/**
 * Cuántos decimales merece un precio.
 *
 * Binance publica el paso real de cada par en `exchangeInfo`, pero son otro
 * megabyte y medio de petición para afinar un decimal: la magnitud acierta en
 * todos los casos que se ven en pantalla, desde BTC a 49.912,13 hasta SHIB a
 * 0,00000912.
 */
function decimalsFor(price: number): number {
  const magnitude = Math.abs(price)
  if (magnitude >= 1_000) return 2
  if (magnitude >= 1) return 3
  if (magnitude >= 0.01) return 5
  return 8
}

export function formatPrice(price: number): string {
  if (!Number.isFinite(price)) return '—'
  return formatter(decimalsFor(price)).format(price)
}

/** La variación de 24 h, siempre con signo: el signo es la mitad del dato. */
export function formatPercent(percent: number): string {
  if (!Number.isFinite(percent)) return '—'
  const sign = percent > 0 ? '+' : ''
  return `${sign}${formatter(2).format(percent)} %`
}

/**
 * El spread, en puntos básicos.
 *
 * En porcentaje no se ve: el de BTCUSDT es 0,0002 %, y una columna llena de
 * «0,00 %» no dice nada. En puntos básicos —centésimas de punto porcentual— el
 * mismo dato son 2 pb, y la diferencia entre un par líquido y uno que no lo es
 * se lee de un vistazo, que es justo para lo que sirve mirar el spread.
 *
 * Devuelve el guion cuando no hay libro: cero no es un spread estrecho, es la
 * ausencia de libro, y pintarlo como 0 pb diría que ese par es el más líquido
 * de la tabla.
 */
export function formatSpread(bps: number): string {
  if (!Number.isFinite(bps)) return '—'
  return `${formatter(bps >= 100 ? 0 : 1).format(bps)} pb`
}

const compact = new Intl.NumberFormat(LOCALE, {
  notation: 'compact',
  maximumFractionDigits: 1,
})

/** Volúmenes: en la tabla no cabe —ni le importa a nadie— el número entero. */
export function formatVolume(volume: number): string {
  if (!Number.isFinite(volume)) return '—'
  return compact.format(volume)
}
