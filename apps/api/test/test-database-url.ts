// The test database, never the development one: vitest.e2e.config.ts sets DATABASE_URL to it.
// biome-ignore lint/style/noProcessEnv: the tests read the variable their Vitest config sets.
export const testDatabaseUrl = process.env.DATABASE_URL;
