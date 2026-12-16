import type { ConfigService } from "@nestjs/config";
import { z } from "zod";

const defaultPort = 3000;
const defaultDatabasePoolMax = 10;
const defaultRateLimitTtlMs = 60_000;
const defaultRateLimitLimit = 100;
const defaultMistralModel = "mistral-small-latest";

const emptyToUndefined = (value: unknown): unknown =>
  value === "" ? undefined : value;

const secretsSchema = z.object({
  DATABASE_URL: z.preprocess(
    emptyToUndefined,
    z
      .string({ error: "Required: a postgres:// connection string" })
      .trim()
      .regex(/^postgres(ql)?:\/\//, "Must be a postgres:// connection string"),
  ),
  // Optional: without it, drafts come from the deterministic writer and Mistral is never called.
  MISTRAL_API_KEY: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(1).optional(),
  ),
});

const settingsSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  DATABASE_POOL_MAX: z.coerce
    .number()
    .int()
    .positive()
    .default(defaultDatabasePoolMax),
  PORT: z.coerce.number().int().positive().default(defaultPort),
  API_RATE_LIMIT_TTL_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(defaultRateLimitTtlMs),
  API_RATE_LIMIT_LIMIT: z.coerce
    .number()
    .int()
    .positive()
    .default(defaultRateLimitLimit),
  MISTRAL_MODEL: z.string().trim().min(1).default(defaultMistralModel),
});

const appConfigSchema = z.object({
  ...secretsSchema.shape,
  ...settingsSchema.shape,
});

export type AppConfig = z.infer<typeof appConfigSchema>;

export type AppConfigService = ConfigService<AppConfig, true>;

export const validateAppConfig = (
  config: Record<string, unknown>,
): AppConfig => {
  const result = appConfigSchema.safeParse(config);

  if (result.success) {
    return result.data;
  }

  // Issues carry the path and our message only, never the rejected value: a secret stays out of the logs.
  const message = result.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");

  throw new Error(`Invalid API environment configuration: ${message}`);
};
