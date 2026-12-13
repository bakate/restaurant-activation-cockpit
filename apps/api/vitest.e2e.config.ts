import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { defineConfig } from "vitest/config";

// Only TEST_DATABASE_URL is read from .env, never DATABASE_URL: the tests must not touch development data.
// The e2e tests always run against PostgreSQL, the database of production: start it with `docker compose up -d`.
const envFile = new URL("./.env", import.meta.url);
const dotEnv = existsSync(envFile)
  ? parseEnv(readFileSync(envFile, "utf8"))
  : {};
const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? dotEnv.TEST_DATABASE_URL ?? "";

if (testDatabaseUrl === "") {
  throw new Error(
    "TEST_DATABASE_URL is required for e2e tests: set it in apps/api/.env (see .env.example).",
  );
}

// The global setup runs in this process: it migrates the test database before the first file.
process.env.TEST_DATABASE_URL = testDatabaseUrl;

export default defineConfig({
  // Vite's defaults swap `development` for `production` under NODE_ENV=production, and `#src/*` would then load a stale `dist/`.
  ssr: { resolve: { conditions: ["development"] } },
  test: {
    environment: "node",
    globals: true,
    include: ["test/**/*.e2e.test.ts"],
    globalSetup: ["test/apply-migrations.global-setup.ts"],
    // Test files share one database: run them one after another.
    fileParallelism: false,
    env: {
      NODE_ENV: "test",
      LOG_LEVEL: "silent",
      DATABASE_URL: testDatabaseUrl,
    },
  },
});
