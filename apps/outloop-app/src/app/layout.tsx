import type { Metadata, Viewport } from 'next'
import './globals.css'
import { Providers } from './providers'
import { ApkBanner } from '@/components/ui/ApkBanner'
import { UpdateGate } from '@/shared/components/UpdateGate'
import { AppIconSync } from '@/shared/components/AppIconSync'

export const metadata: Metadata = {
  other: {
    'Content-Security-Policy':
      "default-src 'self'; " +
      "script-src 'self' 'unsafe-eval' 'unsafe-inline'; " +
      "style-src 'self' 'unsafe-inline'; " +
      "img-src 'self' data: blob: https://*.supabase.co https://*.cartocdn.com https://*.openstreetmap.org; " +
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.cartocdn.com; " +
      "font-src 'self' https://fonts.openmaptiles.org; " +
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
  themeColor: '#070c12',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <Providers>
          <UpdateGate>{children}</UpdateGate>
        </Providers>
        <ApkBanner />
        <AppIconSync />
      </body>
    </html>
  )
}
