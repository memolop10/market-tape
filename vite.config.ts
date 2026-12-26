import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

// A diferencia del portafolio, aquí no se activa el React Compiler a
// propósito: si el compilador memoiza por su cuenta, la mejora de rendimiento
// deja de ser una decisión demostrable y no se puede enseñar el antes.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    // jsdom porque se prueban componentes; el almacén y el buffer no lo
    // necesitan, pero conviven en la misma suite.
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
