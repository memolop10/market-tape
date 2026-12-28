/**
 * La ventana visible: qué filas hay que pintar.
 *
 * Son treinta líneas y por eso no se instala una librería. Con alto de fila
 * fijo, la primera fila visible es `scrollTop / rowHeight`, cuántas caben es
 * `viewportHeight / rowHeight`, y el resto es empujar el bloque con un
 * `translateY`. Sin medir nada, sin observar nada.
 *
 * Es una función pura a propósito: se prueba con números, sin montar un
 * componente ni fingir un scroll en jsdom.
 */

export type VisibleRange = {
  /** Índice de la primera fila a pintar, margen incluido. */
  start: number
  /** Índice de la primera fila que ya no se pinta, al estilo de `slice`. */
  end: number
  /**
   * Cuánto hay que desplazar el bloque de filas.
   *
   * `translateY` y no `top`: mover con transformaciones no obliga al navegador a
   * recalcular el diseño de la página.
   */
  offsetY: number
  /** Alto total del espaciador, para que la barra de scroll no mienta. */
  totalHeight: number
}

export type ComputeVisibleRange = (args: {
  scrollTop: number
  viewportHeight: number
  rowHeight: number
  rowCount: number
  overscan: number
}) => VisibleRange

export const computeVisibleRange: ComputeVisibleRange = ({
  scrollTop,
  viewportHeight,
  rowHeight,
  rowCount,
  overscan,
}) => {
  const totalHeight = rowCount * rowHeight

  // Antes de que el contenedor se haya medido no se pinta ninguna fila. Pintar
  // «unas cuantas por si acaso» sería inventar: en una pantalla alta se verían
  // huecos y en una baja se pagarían filas que nadie mira.
  if (rowCount === 0 || viewportHeight <= 0 || rowHeight <= 0) {
    return { start: 0, end: 0, offsetY: 0, totalHeight }
  }

  // El rebote de las pantallas táctiles manda `scrollTop` negativo o pasado del
  // final; sin acotarlo, la tabla se quedaría en blanco justo al rebotar.
  const clamped = Math.min(Math.max(scrollTop, 0), Math.max(totalHeight - viewportHeight, 0))

  const first = Math.floor(clamped / rowHeight)
  // El `+ 1` es la fila partida: con el scroll a medio camino se ven trozos de
  // una fila más de las que caben enteras.
  const fit = Math.ceil(viewportHeight / rowHeight) + 1

  const start = Math.max(0, first - overscan)
  const end = Math.min(rowCount, first + fit + overscan)

  return {
    start,
    end,
    // El desplazamiento es el de la primera fila **pintada**, margen incluido, y
    // no el del scroll: si se usara `clamped`, el bloque se movería dos veces.
    offsetY: start * rowHeight,
    totalHeight,
  }
}
