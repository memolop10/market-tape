/**
 * La pantalla.
 *
 * `App` no se suscribe a nada del caudal: su trabajo es componer. Si algún día
 * renderiza porque llegó un precio, el proyecto dejó de cumplir lo que afirma.
 */

import { ConnectionBadge } from '@/components/ConnectionBadge'
import { MarketProvider } from '@/components/MarketProvider'
import { StatsPanel } from '@/components/StatsPanel'
import { TapeTable } from '@/components/TapeTable'

export default function App() {
  return (
    <MarketProvider>
      <main className="mx-auto min-h-dvh max-w-4xl px-4 py-8 text-zinc-100">
        <header className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Market Tape</h1>
            <p className="text-sm text-zinc-500">
              Precios en vivo de Binance, sin backend.
            </p>
          </div>
          <ConnectionBadge />
        </header>

        <div className="overflow-x-auto rounded-lg border border-zinc-800">
          <TapeTable />
        </div>

        <footer className="mt-6 space-y-3 border-t border-zinc-800 pt-4">
          <StatsPanel />
          <p className="text-xs text-zinc-600">
            Treinta filas de los pares contra USDT. La tabla larga, el filtro y
            el orden por columna llegan en la fase 2; la reconexión, en la 3.
          </p>
        </footer>
      </main>
    </MarketProvider>
  )
}
