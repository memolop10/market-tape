import { describe, expect, it } from 'vitest'
import { formatPercent, formatPrice, formatVolume } from '@/lib/format'

describe('formatPrice', () => {
  // El rango real de Binance va de BTC a cincuenta mil hasta SHIB a ocho
  // decimales: un número fijo de decimales rompe por un extremo o por el otro.
  it('ajusta los decimales a la magnitud del precio', () => {
    expect(formatPrice(49_912.13)).toBe('49,912.13')
    expect(formatPrice(1_589.0205)).toBe('1,589.02')
    expect(formatPrice(12.3456)).toBe('12.346')
    expect(formatPrice(0.08123)).toBe('0.08123')
    expect(formatPrice(0.00000912)).toBe('0.00000912')
  })

  // Un símbolo que todavía no recibió precio no puede pintar `NaN` en la tabla:
  // la interfaz no miente sobre lo que no sabe.
  it('no inventa un número cuando no hay dato', () => {
    expect(formatPrice(Number.NaN)).toBe('—')
    expect(formatPrice(Number.POSITIVE_INFINITY)).toBe('—')
  })
})

describe('formatPercent', () => {
  it('siempre lleva signo, porque el signo es la mitad del dato', () => {
    expect(formatPercent(1.028)).toBe('+1.03 %')
    expect(formatPercent(-3.5)).toBe('-3.50 %')
    expect(formatPercent(0)).toBe('0.00 %')
  })
})

describe('formatVolume', () => {
  // El separador que mete `Intl` entre número y unidad es un espacio duro, no
  // uno normal: quien parta esta cadena por ' ' no va a encontrar nada.
  it('abrevia: en la columna no cabe el número entero', () => {
    expect(formatVolume(23_454.78)).toBe('23.5\u00a0k')
    expect(formatVolume(950)).toBe('950')
  })
})
