import { defineConfig } from 'vitest/config'
import { resolve } from 'path'

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    alias: {
      '@outloop/domain': resolve(__dirname, '../../packages/domain/src/index.ts'),
      '@outloop/ui': resolve(__dirname, '../../packages/ui/src/index.ts'),
      '@/': resolve(__dirname, './src/'),
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/modules/**/application/**/*.ts'],
      exclude: ['**/*.test.ts', '**/__tests__/**'],
    },
  },
})
