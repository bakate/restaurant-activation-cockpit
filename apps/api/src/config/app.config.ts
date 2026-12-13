import type { ConfigService } from "@nestjs/config";
import { z } from "zod";

const defaultPort = 3000;
const defaultDatabasePoolMax = 10;

const emptyToUndefined = (value: unknown): unknown =>
  value === "" ? undefined : value;

const secretsSchema = z.object({
  DATABASE_URL: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .regex(/^postgres(ql)?:\/\//, "Must be a postgres:// connection string")
      .optional(),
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
});

const appConfigSchema = z
  .object({ ...secretsSchema.shape, ...settingsSchema.shape })
  .superRefine((config, context) => {
    if (config.NODE_ENV === "production" && config.DATABASE_URL === undefined) {
      context.addIssue({
        code: "custom",
        path: ["DATABASE_URL"],
        message: "DATABASE_URL is required in production",
      });
    }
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
