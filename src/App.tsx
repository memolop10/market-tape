/**
 * La raíz. Solo monta el proveedor: la pantalla vive dentro, porque todo lo que
 * lee el almacén necesita el contexto por encima.
 */

import { MarketProvider } from '@/components/MarketProvider'
import { TapeScreen } from '@/components/TapeScreen'

export default function App() {
  return (
    <MarketProvider>
      <TapeScreen />
    </MarketProvider>
  )
}
