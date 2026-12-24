import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 2,
  timeout: 40_000,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:4519", viewport: { width: 1440, height: 900 }, timezoneId: "America/Chicago", locale: "en-US", launchOptions: { args: ["--mute-audio"] } },
  webServer: { command: "node e2e/serve.ts", port: 4519, reuseExistingServer: false },
});
