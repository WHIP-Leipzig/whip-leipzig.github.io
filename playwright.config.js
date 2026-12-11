import { defineConfig, devices } from "@playwright/test";

// Accessibility tests against the production build in _site/ (run `npm run build` first, or use
// `npm test`, which does both). Firefox only: axe results barely depend on the engine.
export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: "http://127.0.0.1:8080",
  },
  projects: [{ name: "firefox", use: { ...devices["Desktop Firefox"] } }],
  webServer: {
    command: "node tests/serve.js",
    url: "http://127.0.0.1:8080/",
    reuseExistingServer: !process.env.CI,
  },
});
