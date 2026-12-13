import { defineConfig } from "drizzle-kit";

// Generating a migration compares the schema with the previous snapshots, never with a database.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/shared/infrastructure/database/schema.ts",
  out: "./drizzle",
  strict: true,
  verbose: true,
});
