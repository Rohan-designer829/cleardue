import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: /.*\.spec\.ts$/,
  timeout: 40000,
  expect: { timeout: 5000 },
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3022",
    actionTimeout: 5000,
    viewport: { width: 1440, height: 920 },
    launchOptions: { executablePath: process.env.CHROMIUM || undefined },
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run start -- -H 127.0.0.1 -p 3022",
    port: 3022,
    reuseExistingServer: !process.env.CI,
    timeout: 60000,
  },
});
