import { defineConfig } from '@playwright/test';

/** Safari's engine at iPhone 15 size (393 x 852 points, 3x), in both themes. Runs in GitHub Actions before anything goes live. */
const phone = { browserName: 'webkit' as const, viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
export default defineConfig({
  testDir: 'e2e', outputDir: 'shots/run', timeout: 90_000, retries: 2, workers: 2, reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  use: { baseURL: 'http://localhost:4173/fretlab/', serviceWorkers: 'block', trace: 'retain-on-failure' },
  webServer: { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173/fretlab/', reuseExistingServer: true },
  projects: [
    { name: 'ebony', use: { ...phone, colorScheme: 'dark' } },
    { name: 'maple', use: { ...phone, colorScheme: 'light' } },
  ],
});
