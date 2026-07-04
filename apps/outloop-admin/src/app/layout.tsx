import type { Metadata } from 'next'
import './globals.css'
import { Providers } from './providers'

export const metadata: Metadata = {
  title: 'Outloop Admin',
  description: 'Panel de administración de Outloop',
  robots: 'noindex, nofollow',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className="h-full bg-zinc-50">
      <body className="h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
