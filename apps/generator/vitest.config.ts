import { defineConfig } from "vitest/config";

export default defineConfig({
  ssr: { resolve: { conditions: ["development"] } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
