import type { NextConfig } from 'next'

// Política de CSP en modo report-only: no bloquea nada todavía (para no
// romper el panel en producción sin haberla probado antes), pero deja
// registro en devtools de qué se estaría bloqueando si se pasara a
// enforcing. Es intencionalmente permisiva en script-src/style-src por el
// hydration/estilos inline de Next; el objetivo de esta primera fase es
// tener frame-ancestors + base-uri + object-src ya restringidos, que son
// los que mitigan clickjacking e inyección de <object>/<base> sin riesgo
// de romper nada.
const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://*.supabase.co https://lh3.googleusercontent.com",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ')

const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy-Report-Only', value: CSP_REPORT_ONLY },
  // Panel de admin: nunca debe poder embeberse en un iframe (mitiga
  // clickjacking sobre acciones sensibles como ban/verify/grant-pro).
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
]

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**.supabase.co' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
    ],
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production',
  },
  // Transpile workspace packages
  transpilePackages: ['@outloop/ui', '@outloop/domain'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: SECURITY_HEADERS,
      },
    ]
  },
}

export default nextConfig
