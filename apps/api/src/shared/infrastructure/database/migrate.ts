import { loadEnvFile } from "#src/config/load-env-file";
import { applyMigrations } from "./migrations";

loadEnvFile();

// Runs as its own process before the API starts (Dockerfile): a failed migration never leaves
// the API half-started, and the previous deploy keeps serving.
const run = async (): Promise<void> => {
  // biome-ignore lint/style/noProcessEnv: a release script that runs without Nest, so without AppConfig.
  const connectionString = process.env.DATABASE_URL;

  if (connectionString === undefined || connectionString === "") {
    throw new Error("DATABASE_URL is required to apply the migrations.");
  }

  await applyMigrations({ connectionString });
  process.stdout.write("Migrations applied.\n");
};

void run().catch((error: unknown) => {
  process.stderr.write(
    `Migration failed: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
