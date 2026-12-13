import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { defineConfig } from "vitest/config";

// Only TEST_DATABASE_URL is read from .env, never DATABASE_URL: the tests must not touch development data.
const envFile = new URL("./.env", import.meta.url);
const dotEnv = existsSync(envFile)
  ? parseEnv(readFileSync(envFile, "utf8"))
  : {};
const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? dotEnv.TEST_DATABASE_URL ?? "";

export default defineConfig({
  // Vite's defaults swap `development` for `production` under NODE_ENV=production, and `#src/*` would then load a stale `dist/`.
  ssr: { resolve: { conditions: ["development"] } },
  test: {
    environment: "node",
    globals: true,
    include: ["test/**/*.e2e.test.ts"],
    // Test files share one database: run them one after another.
    fileParallelism: false,
    env: {
      NODE_ENV: "test",
      LOG_LEVEL: "silent",
      DATABASE_URL: testDatabaseUrl,
    },
  },
});
