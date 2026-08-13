import { defineConfig, devices } from "@playwright/test";

const isWindows = process.platform === "win32";
const python = isWindows ? ".venv\\\\Scripts\\\\python.exe" : ".venv/bin/python";
const backendCommand = `cd backend && ${python} -m uvicorn app.main:app --host 127.0.0.1 --port 8010`;
const staticCommand = isWindows
  ? "backend\\\\.venv\\\\Scripts\\\\python.exe -m http.server 4174 --bind 127.0.0.1"
  : "backend/.venv/bin/python -m http.server 4174 --bind 127.0.0.1";

export default defineConfig({
  testDir: "./e2e",
  testIgnore: "react-design-system.spec.js",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4174",
    trace: "retain-on-failure",
    screenshot: "only-on-failure"
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] }
    }
  ],
  webServer: [
    {
      command: backendCommand,
      url: "http://127.0.0.1:8010/ready",
      reuseExistingServer: true,
      timeout: 120_000
    },
    {
      command: staticCommand,
      url: "http://127.0.0.1:4174/fastapi.html",
      reuseExistingServer: true,
      timeout: 30_000
    }
  ]
});
