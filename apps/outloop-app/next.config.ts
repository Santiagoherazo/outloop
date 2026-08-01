import type { NextConfig } from 'next'

const isCapacitor = process.env.BUILD_MODE === 'capacitor'

// Ver comentario equivalente en apps/outloop-admin/next.config.ts. Se agregan
// además los dominios del mapa (tiles de CARTO y glyphs de openmaptiles) que
// usa MapView.tsx.
const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.supabase.co https://lh3.googleusercontent.com https://a.basemaps.cartocdn.com https://b.basemaps.cartocdn.com https://c.basemaps.cartocdn.com",
  "font-src 'self' data: https://fonts.openmaptiles.org",
  "connect-src 'self' https://*.supabase.co https://a.basemaps.cartocdn.com https://b.basemaps.cartocdn.com https://c.basemaps.cartocdn.com https://fonts.openmaptiles.org",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ')

const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy-Report-Only', value: CSP_REPORT_ONLY },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
]

const nextConfig: NextConfig = {
  ...(isCapacitor && {
    output: 'export',
    trailingSlash: true,
    distDir: 'out',
  }),
  images: {
    unoptimized: isCapacitor,
    remotePatterns: [
      { protocol: 'https', hostname: '**.supabase.co' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
    ],
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production',
  },
  // Transpile workspace packages so Next.js can compile them
  transpilePackages: ['@outloop/ui', '@outloop/domain'],
  // `headers()` no tiene efecto con output:'export' (build de Capacitor,
  // que es un bundle 100% estático empaquetado en la app móvil y no pasa
  // por un servidor Next). Para ese build, las cabeceras HTTP las debe
  // poner el WebView/proxy nativo si hace falta; aquí solo aplican al
  // deploy en Vercel (build normal, la de outloop-app/vercel.json).
  ...(!isCapacitor && {
    async headers() {
      return [
        {
          source: '/:path*',
          headers: SECURITY_HEADERS,
        },
      ]
    },
  }),
}

export default nextConfig
