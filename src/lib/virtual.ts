/**
 * La ventana visible: qué filas hay que pintar. Pendiente de la fase 2.
 *
 * Son treinta líneas y por eso no se instala una librería. Con alto de fila
 * fijo, la primera fila visible es `scrollTop / ROW_HEIGHT`, cuántas caben es
 * `viewportHeight / ROW_HEIGHT`, y el resto es empujar el bloque con un
 * `translateY`. Sin medir nada, sin observar nada.
 *
 * Es una función pura a propósito: la fase 4 la prueba con números, sin montar
 * un componente ni fingir un scroll en jsdom.
 */

export type VisibleRange = {
  /** Índice de la primera fila a pintar, margen incluido. */
  start: number
  /** Índice de la primera fila que ya no se pinta, al estilo de `slice`. */
  end: number
  /**
   * Cuánto hay que desplazar el bloque de filas.
   *
   * `translateY` y no `top`: mover con transformaciones no provoca que el
   * navegador recalcule el diseño de la página.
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
