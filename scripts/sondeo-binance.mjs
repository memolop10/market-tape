/**
 * Sondeo de los streams de Binance.
 *
 * Existe porque las cifras del PLAN tienen que ser medidas y no citadas: este
 * script es el que produjo la tabla de «El matiz que cambia el diseño», y es el
 * que hay que volver a correr cuando Binance cambie algo —ya retiraron
 * `!ticker@arr` y `!bookTicker` sin avisar en la documentación—.
 *
 *   node scripts/sondeo-binance.mjs              # montaje por defecto
 *   node scripts/sondeo-binance.mjs 200 trade 25 # 200 símbolos, @trade, 25 s
 *   node scripts/sondeo-binance.mjs 200 depth    # profundidad, diferencial
 *   node scripts/sondeo-binance.mjs 200 book     # el mejor precio de cada lado
 *
 * No necesita clave ni dependencias: Node 22 ya trae `fetch` y `WebSocket`.
 */

const [, , nArg = '50', tipo = 'trade', segsArg = '20'] = process.argv
const n = Number(nArg)
const segundos = Number(segsArg)
const SUFIJOS = {
  trade: '@trade',
  depth: '@depth@100ms',
  // El de todo el mercado (`!bookTicker`) está retirado y no entrega un
  // paquete; el individual es otro stream y hay que medirlo aparte en vez de
  // darlo por muerto con él.
  book: '@bookTicker',
}
const sufijo = SUFIJOS[tipo] ?? SUFIJOS.trade

// Los pares más líquidos primero: suscribirse a los 3.779 símbolos daría una
// media engañosa, porque la cola del mercado no cotiza.
const res = await fetch('https://api.binance.com/api/v3/ticker/24hr')
const todos = await res.json()
const usdt = todos
  .filter((t) => t.symbol.endsWith('USDT') && Number(t.count) > 0)
  .sort((a, b) => Number(b.quoteVolume) - Number(a.quoteVolume))

console.log(`universo REST: ${todos.length} símbolos, ${usdt.length} pares USDT con operaciones`)
console.log(`sondeando ${n} × ${sufijo} + !miniTicker@arr durante ${segundos} s\n`)

const ws = new WebSocket('wss://stream.binance.com:9443/ws')
const porSegundo = new Map()
let individuales = 0
let simbolosDeMini = 0
let paquetesDeMini = 0
const t0 = Date.now()

ws.onopen = () => {
  // Dos mensajes y no doscientos: el tope de Binance es de 5 mensajes
  // entrantes por segundo, así que las suscripciones van en lotes grandes.
  ws.send(JSON.stringify({ method: 'SUBSCRIBE', params: ['!miniTicker@arr'], id: 1 }))
  ws.send(JSON.stringify({
    method: 'SUBSCRIBE',
    params: usdt.slice(0, n).map((t) => t.symbol.toLowerCase() + sufijo),
    id: 2,
  }))
}

ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  let cuantas
  if (Array.isArray(m)) {
    paquetesDeMini++
    simbolosDeMini += m.length
    cuantas = m.length
  } else if (m.e || m.s) {
    // `@bookTicker` no manda `e`: se reconoce por el símbolo. Sin esta rama, el
    // sondeo contaría cero y parecería otro stream muerto.
    individuales++
    cuantas = 1
  } else {
    return // respuesta de control a un SUBSCRIBE
  }
  const seg = Math.floor((Date.now() - t0) / 1000)
  porSegundo.set(seg, (porSegundo.get(seg) ?? 0) + cuantas)
}

setTimeout(() => {
  const transcurrido = (Date.now() - t0) / 1000
  // El primer segundo se descarta: las suscripciones todavía estaban subiendo.
  const muestras = [...porSegundo.entries()]
    .filter(([seg]) => seg > 1)
    .map(([, v]) => v)
    .sort((a, b) => a - b)
  const pct = (q) => muestras[Math.floor(muestras.length * q)] ?? 0

  console.log(`${sufijo}: ${individuales} mensajes -> ${(individuales / transcurrido).toFixed(0)}/s`)
  console.log(`!miniTicker@arr: ${paquetesDeMini} paquetes, ${simbolosDeMini} símbolos -> ${(simbolosDeMini / transcurrido).toFixed(0)} actualizaciones/s`)
  console.log(`\nACTUALIZACIONES DE PRECIO POR SEGUNDO: mediana ${pct(0.5)} · p95 ${pct(0.95)} · pico ${muestras.at(-1)}`)
  ws.close()
  process.exit(0)
}, segundos * 1000)
