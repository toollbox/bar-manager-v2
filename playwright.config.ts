import { defineConfig } from "@playwright/test";

// A dedicated port and build directory keep e2e runs away from a developer's
// `npm run dev` on :3000. The server is always started fresh (never reused),
// from a production build, so tests cannot hit a stale server or race the dev
// compiler and HMR while a page is still hydrating.
const port = 3100;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  timeout: 90000,
  expect: { timeout: 15000 },
  use: {
    baseURL,
    browserName: "chromium",
    headless: true,
    actionTimeout: 15000,
    navigationTimeout: 30000,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npm run build && npm run start -- --hostname 127.0.0.1 --port ${port}`,
    url: `${baseURL}/login`,
    reuseExistingServer: false,
    timeout: 300000,
    stdout: "pipe",
    stderr: "pipe",
    env: {
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_DIST_DIR: ".next-e2e",
      NEXT_PUBLIC_ENABLE_STARTER_BAR: "true",
    },
  },
});
