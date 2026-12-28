import { defineConfig, devices } from "@playwright/test";

const WITH_CLAUDE = 3100;
const NO_KEY = 3101;
const STAND_IN = 3199;

const start = (port: number) => `npx next start -p ${port}`;

/** Runs against a production build: `npm run build` first. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  timeout: 60_000,
  expect: { timeout: 20_000 },
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: { channel: process.env.PW_CHANNEL, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: process.env.PW_CHANNEL, baseURL: `http://localhost:${WITH_CLAUDE}` }, testIgnore: /no-key/ },
    { name: "phone", use: { ...devices["Pixel 7"], channel: process.env.PW_CHANNEL, baseURL: `http://localhost:${WITH_CLAUDE}` }, testMatch: /loop|screens|tour/ },
    { name: "no-key", use: { ...devices["Desktop Chrome"], channel: process.env.PW_CHANNEL, baseURL: `http://localhost:${NO_KEY}` }, testMatch: /no-key/ },
  ],
  webServer: [
    { command: "node e2e/stand-in-claude.mjs", port: STAND_IN, env: { PORT: String(STAND_IN) } },
    { command: start(WITH_CLAUDE), port: WITH_CLAUDE, env: { ANTHROPIC_API_KEY: "test-only", ANTHROPIC_BASE_URL: `http://localhost:${STAND_IN}` } },
    { command: start(NO_KEY), port: NO_KEY, env: { ANTHROPIC_API_KEY: "" } },
  ],
});
