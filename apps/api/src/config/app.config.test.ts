import { describe, expect, it } from "vitest";

import { validateAppConfig } from "./app.config";

const databaseUrl = "postgres://app:app@localhost:5432/app";

describe("API configuration: validated once at startup", () => {
  it("Given a database URL alone, when the configuration is validated, then every setting takes its default", () => {
    const config = validateAppConfig({ DATABASE_URL: databaseUrl });

    expect(config).toEqual({
      NODE_ENV: "development",
      LOG_LEVEL: "info",
      DATABASE_URL: databaseUrl,
      DATABASE_POOL_MAX: 10,
      PORT: 3000,
      API_RATE_LIMIT_TTL_MS: 60_000,
      API_RATE_LIMIT_LIMIT: 100,
      MISTRAL_MODEL: "mistral-small-latest",
    });
  });

  it("Given numeric settings as text, when the configuration is validated, then they become numbers", () => {
    const config = validateAppConfig({
      DATABASE_URL: databaseUrl,
      PORT: "3100",
      DATABASE_POOL_MAX: "5",
    });

    expect(config.PORT).toBe(3100);
    expect(config.DATABASE_POOL_MAX).toBe(5);
  });

  it("Given a port that is not a number, when the configuration is validated, then startup fails", () => {
    expect(() =>
      validateAppConfig({ DATABASE_URL: databaseUrl, PORT: "not-a-port" }),
    ).toThrow("Invalid API environment configuration");
  });

  it.each([
    { case: "no database URL", variables: {} },
    { case: "an empty database URL", variables: { DATABASE_URL: "" } },
  ])(
    "Given $case, when the configuration is validated, then startup fails",
    ({ variables }) => {
      expect(() => validateAppConfig(variables)).toThrow(
        "DATABASE_URL: Required: a postgres:// connection string",
      );
    },
  );

  it("Given a non-PostgreSQL database URL, when the configuration is validated, then startup fails", () => {
    expect(() =>
      validateAppConfig({ DATABASE_URL: "mysql://localhost:3306/app" }),
    ).toThrow("DATABASE_URL: Must be a postgres:// connection string");
  });

  it("Given a rejected secret, when the configuration is validated, then the error never shows its value", () => {
    const secretUrl = "mysql://root:s3cr3t@db.internal/app";

    expect(() => validateAppConfig({ DATABASE_URL: secretUrl })).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining("s3cr3t"),
      }),
    );
  });
});
