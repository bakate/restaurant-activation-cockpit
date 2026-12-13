import { describe, expect, it } from "vitest";

import { validateAppConfig } from "./app.config";

const databaseUrl = "postgres://app:app@localhost:5432/app";

describe("API configuration: validated once at startup", () => {
  it("Given no variable, when the configuration is validated, then every setting takes its default", () => {
    const config = validateAppConfig({});

    expect(config).toEqual({
      NODE_ENV: "development",
      LOG_LEVEL: "info",
      DATABASE_URL: undefined,
      DATABASE_POOL_MAX: 10,
      PORT: 3000,
    });
  });

  it("Given numeric settings as text, when the configuration is validated, then they become numbers", () => {
    const config = validateAppConfig({ PORT: "3100", DATABASE_POOL_MAX: "5" });

    expect(config.PORT).toBe(3100);
    expect(config.DATABASE_POOL_MAX).toBe(5);
  });

  it("Given a port that is not a number, when the configuration is validated, then startup fails", () => {
    expect(() => validateAppConfig({ PORT: "not-a-port" })).toThrow(
      "Invalid API environment configuration",
    );
  });

  it("Given a non-PostgreSQL database URL, when the configuration is validated, then startup fails", () => {
    expect(() =>
      validateAppConfig({ DATABASE_URL: "mysql://localhost:3306/app" }),
    ).toThrow("DATABASE_URL");
  });

  it("Given a rejected secret, when the configuration is validated, then the error never shows its value", () => {
    const secretUrl = "mysql://root:s3cr3t@db.internal/app";

    expect(() => validateAppConfig({ DATABASE_URL: secretUrl })).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining("s3cr3t"),
      }),
    );
  });

  it("Given an empty database URL, when the configuration is validated, then the database is not configured", () => {
    expect(
      validateAppConfig({ DATABASE_URL: "" }).DATABASE_URL,
    ).toBeUndefined();
  });

  it("Given production without a database URL, when the configuration is validated, then startup fails", () => {
    expect(() => validateAppConfig({ NODE_ENV: "production" })).toThrow(
      "DATABASE_URL is required in production",
    );
  });

  it("Given production with a database URL, when the configuration is validated, then it is accepted", () => {
    const config = validateAppConfig({
      NODE_ENV: "production",
      DATABASE_URL: databaseUrl,
    });

    expect(config.DATABASE_URL).toBe(databaseUrl);
  });
});
