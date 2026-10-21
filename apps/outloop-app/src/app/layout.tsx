import type { Metadata, Viewport } from 'next'
import { Manrope, Outfit } from 'next/font/google'
import './globals.css'
import { Providers } from './providers'
import { ApkBanner } from '@/components/ui/ApkBanner'
import { UpdateGate } from '@/shared/components/UpdateGate'
import { AppIconSync } from '@/shared/components/AppIconSync'

const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap' })
const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit', display: 'swap' })

export const metadata: Metadata = {
  other: {
    'Content-Security-Policy':
      "default-src 'self'; " +
      "script-src 'self' 'unsafe-eval' 'unsafe-inline'; " +
      "style-src 'self' 'unsafe-inline'; " +
      "img-src 'self' data: blob: https://*.supabase.co https://tiles.openfreemap.org; " +
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://tiles.openfreemap.org; " +
      "font-src 'self'; " +
      "worker-src blob:;",
  },
  title: 'Outloop — Conecta con personas que vibran igual',
  description: 'Micro-comunidades efímeras de afinidad profunda en Medellín',
  manifest: '/manifest.json',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Outloop' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#0c0c16',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className={`${manrope.variable} ${outfit.variable}`}>
        <Providers>
          <UpdateGate>{children}</UpdateGate>
        </Providers>
        <ApkBanner />
        <AppIconSync />
      </body>
    </html>
  )
}
