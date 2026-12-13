import { existsSync } from "node:fs";
import { resolve } from "node:path";

export const loadEnvFile = (): void => {
  const envFile = resolve(__dirname, "../../.env");

  if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
  }
};
