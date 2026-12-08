import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

declare const process: {
  env: Record<string, string | undefined>
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/',
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 900,
  },
  resolve: {
    alias: {
      '@maskrail/core': new URL('../../packages/core/src/index.ts', import.meta.url).pathname,
      '@maskrail/image-redactor-core': new URL('../../packages/image-redactor-core/src/index.ts', import.meta.url).pathname,
      '@maskrail/pdf-redactor-core': new URL('../../packages/pdf-redactor-core/src/index.ts', import.meta.url).pathname,
      '@maskrail/rules': new URL('../../packages/rules/src/index.ts', import.meta.url).pathname,
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['apps/studio/src/**/*.test.ts', 'apps/studio/src/**/*.test.tsx', 'packages/**/*.test.ts'],
  },
})
