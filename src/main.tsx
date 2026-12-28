import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { startVitals } from '@/metrics/vitals'

/**
 * La medición arranca antes del primer render y una sola vez.
 *
 * Fuera del árbol de React a propósito: los observadores del navegador no son
 * estado de la interfaz, y dentro de un componente `StrictMode` los registraría
 * dos veces en desarrollo, con lo que cada métrica se contaría doble.
 *
 * De momento salen por consola. Enseñarlas en el panel es parte de la fase 4, y
 * requiere decidir antes qué se enseña: INP no llega hasta que alguien
 * interactúa, y un hueco en blanco esperando un número es peor que no ponerlo.
 * Ojo al leerlas en desarrollo: el build sin optimizar infla LCP e INP, así que
 * las cifras que valen son las de `npm run preview` o las del sitio publicado.
 */
startVitals((metric) => {
  const value = metric.name === 'CLS' ? metric.value.toFixed(3) : `${Math.round(metric.value)} ms`
  console.info(`[web-vitals] ${metric.name}: ${value} (${metric.rating})`)
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
