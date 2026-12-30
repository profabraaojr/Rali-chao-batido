import { defineConfig } from '@playwright/test';

const executablePath = process.env.CHROMIUM_PATH;

// The tests go straight to the menu; the opening has a test of its own.
const skipIntro = [4173, 4174].map((port) => ({
  origin: `http://127.0.0.1:${port}`,
  localStorage: [{ name: 'chao-batido.settings', value: '{"intro":false}' }],
}));

export default defineConfig({
  testDir: 'tests/browser',
  // Without a graphics card the page runs slowly, so waits are longer than usual.
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: true,
  // The machine of the repository has no graphics card; two pages at once starve each other.
  workers: process.env.CI ? 1 : 2,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    locale: 'pt-BR',
    storageState: { cookies: [], origins: skipIntro },
    actionTimeout: 30_000,
    launchOptions: executablePath ? { executablePath } : {},
  },
  webServer: [
    {
      command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
      url: 'http://127.0.0.1:4173',
    },
    {
      // Serves each file separately, so that a test can replace the track with a short one.
      command: 'npm run dev -- --host 127.0.0.1 --port 4174 --strictPort',
      url: 'http://127.0.0.1:4174',
    },
  ],
});
