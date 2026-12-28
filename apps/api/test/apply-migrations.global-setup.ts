import { applyMigrations } from "#src/shared/infrastructure/database/migrations";

// Runs once before the e2e files, against the test database only (vitest.e2e.config.ts).
export default async (): Promise<void> => {
  // biome-ignore lint/style/noProcessEnv: the Vitest config sets it, before any test file runs.
  const connectionString = process.env.TEST_DATABASE_URL;

  if (connectionString === undefined || connectionString === "") {
    throw new Error(
      "TEST_DATABASE_URL is required to migrate the test database.",
    );
  }

  await applyMigrations({ connectionString });
};
