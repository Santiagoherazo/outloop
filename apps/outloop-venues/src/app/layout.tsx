import type { Metadata } from 'next'
import './globals.css'
import { Providers } from './providers'

export const metadata: Metadata = {
  title: 'Outloop para negocios',
  description: 'Registra tu establecimiento y llega a la comunidad Outloop',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className="h-full">
      <body className="h-full bg-ink-950">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
