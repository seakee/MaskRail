import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/base-path.spec.ts',
  reporter: [['list']],
  outputDir: 'bin/tmp/test/playwright-base',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium-base-path',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command:
      'pnpm --filter @maskrail/studio exec vite preview --host 127.0.0.1 --port 4173 --strictPort --base /MaskRail/',
    url: 'http://127.0.0.1:4173/MaskRail/',
    reuseExistingServer: false,
    timeout: 30_000,
  },
})
