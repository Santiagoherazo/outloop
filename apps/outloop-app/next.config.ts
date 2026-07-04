import type { NextConfig } from 'next'

const isCapacitor = process.env.BUILD_MODE === 'capacitor'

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
}

export default nextConfig
