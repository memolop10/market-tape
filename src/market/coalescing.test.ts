/**
 * La simulación que produce la primera fila de la tabla de antes y después.
 *
 * No toca la red: genera el caudal con un generador sembrado, así que el número
 * es el mismo en esta máquina y en la CI. Mide lo único que hoy se puede medir
 * —todavía no hay tabla que pintar— y sirve para que el día que la haya, la
 * comparación no empiece de cero.
 */

import { describe, expect, it } from 'vitest'
import { createUpdateBuffer } from '@/market/buffer'

/** Generador sembrado: el mismo caudal en cada ejecución. */
function seededRandom(seed: number) {
  let state = seed
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    return state / 2_147_483_648
  }
}

type Resultado = {
  mensajes: number
  /** Veces que el consumidor tiene que despertarse. */
  despertares: number
  /** Actualizaciones de celda que acaban llegando. */
  actualizaciones: number
}

/**
 * Reparte el caudal entre `symbols` pares y lo vacía cada 16 ms.
 *
 * `concentration` decide cuánto se concentra en los más líquidos: 1 reparte por
 * igual, 0,1 hace que el diez por ciento de los pares se lleve la mayoría de los
 * mensajes, que es lo que pasa de verdad —BTCUSDT mueve quince operaciones por
 * segundo y XRPUSDT menos de una—.
 */
function simular({
  messagesPerSecond,
  seconds,
  symbols,
  concentration,
}: {
  messagesPerSecond: number
  seconds: number
  symbols: number
  concentration: number
}): { conBuffer: Resultado; sinBuffer: Resultado } {
  const random = seededRandom(42)
  const buffer = createUpdateBuffer()
  const liquidos = Math.max(1, Math.round(symbols * concentration))

  const totalMensajes = messagesPerSecond * seconds
  const cuadros = Math.round((seconds * 1_000) / 16)
  const porCuadro = totalMensajes / cuadros

  let actualizaciones = 0
  let despertares = 0
  let emitidos = 0

  for (let cuadro = 0; cuadro < cuadros; cuadro++) {
    const hasta = Math.round((cuadro + 1) * porCuadro)
    while (emitidos < hasta) {
      // Ochenta por ciento de los mensajes para los pares líquidos.
      const indice =
        random() < 0.8
          ? Math.floor(random() * liquidos)
          : Math.floor(random() * symbols)
      buffer.push({
        symbol: `SYM${indice}`,
        last: 100 + random(),
        updatedAt: cuadro * 16 + emitidos,
      })
      emitidos++
    }

    const { patches } = buffer.drain()
    if (patches.size > 0) {
      despertares++
      actualizaciones += patches.size
    }
  }

  return {
    conBuffer: { mensajes: emitidos, despertares, actualizaciones },
    // Sin buffer, cada mensaje despierta al consumidor y es una actualización:
    // es exactamente lo que hace el modo `?render=full`.
    sinBuffer: { mensajes: emitidos, despertares: emitidos, actualizaciones: emitidos },
  }
}

describe('el buffer frente al caudal', () => {
  // Mil mensajes por segundo es la cifra que el proyecto presume, medida con 200
  // streams de profundidad.
  it('convierte diez mil mensajes en seiscientos despertares', () => {
    const { conBuffer, sinBuffer } = simular({
      messagesPerSecond: 1_000,
      seconds: 10,
      symbols: 200,
      concentration: 0.1,
    })

    console.log(
      JSON.stringify({
        caudal: '1.000 msg/s · 10 s · 200 pares',
        sinBuffer,
        conBuffer,
        reduccionDeDespertares: +(sinBuffer.despertares / conBuffer.despertares).toFixed(1),
        reduccionDeActualizaciones: +(
          sinBuffer.actualizaciones / conBuffer.actualizaciones
        ).toFixed(1),
      }),
    )

    expect(conBuffer.mensajes).toBe(10_000)
    // Lo que de verdad hace el buffer: el consumidor se despierta una vez por
    // cuadro, no una vez por mensaje. Ahí está el factor grande.
    expect(conBuffer.despertares).toBeLessThanOrEqual(625)
    expect(sinBuffer.despertares / conBuffer.despertares).toBeGreaterThan(10)
    // Y nunca puede entregar más de lo que recibió.
    expect(conBuffer.actualizaciones).toBeLessThanOrEqual(conBuffer.mensajes)
  })

  // El matiz honesto: fundir precios ahorra poco cuando el caudal está repartido
  // entre muchos pares, porque dos mensajes del mismo símbolo rara vez caen en el
  // mismo cuadro. Lo que ahorra siempre es el número de despertares.
  it('funde más cuanto más se concentra el caudal', () => {
    const repartido = simular({
      messagesPerSecond: 1_000,
      seconds: 5,
      symbols: 2_000,
      concentration: 1,
    })
    const concentrado = simular({
      messagesPerSecond: 1_000,
      seconds: 5,
      symbols: 20,
      concentration: 1,
    })

    const fusionRepartida =
      1 - repartido.conBuffer.actualizaciones / repartido.conBuffer.mensajes
    const fusionConcentrada =
      1 - concentrado.conBuffer.actualizaciones / concentrado.conBuffer.mensajes

    console.log(
      JSON.stringify({
        repartido: `${(fusionRepartida * 100).toFixed(0)} % fundido con 2.000 pares`,
        concentrado: `${(fusionConcentrada * 100).toFixed(0)} % fundido con 20 pares`,
      }),
    )

    expect(fusionConcentrada).toBeGreaterThan(fusionRepartida)
  })
})
