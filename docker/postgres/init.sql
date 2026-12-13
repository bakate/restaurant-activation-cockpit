-- Runs once, when the volume is created: a separate database for e2e tests,
-- so `pnpm test:e2e` never touches your local data.
CREATE DATABASE app_test OWNER app;
