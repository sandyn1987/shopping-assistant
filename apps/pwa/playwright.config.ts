import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:4179/shopping-assistant/";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  outputDir: "./test-results",
  use: { baseURL, locale: "ja-JP" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 800 } } },
    { name: "webkit", use: { ...devices["iPhone 13"] } },
  ],
  webServer: {
    command: "npm run pwa:preview -- --host 127.0.0.1 --port 4179 --strictPort --base /shopping-assistant/",
    cwd: fileURLToPath(new URL("../../", import.meta.url)),
    url: baseURL,
  },
});
