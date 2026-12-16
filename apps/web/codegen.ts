import type { CodegenConfig } from "@graphql-codegen/cli";

// Typed documents from the SDL the API commits (ADR 0002): a contract change in the API shows
// here as a type error. Run `pnpm --filter web codegen` after changing a query or the schema.
const config: CodegenConfig = {
  schema: "../api/schema.gql",
  documents: ["src/**/*.{ts,tsx}", "!src/generated/**"],
  generates: {
    "src/generated/graphql/": {
      preset: "client",
      config: {
        // Plain strings, sent with fetch: the browser needs no GraphQL runtime.
        documentMode: "string",
        enumsAsTypes: true,
        useTypeImports: true,
      },
      presetConfig: { fragmentMasking: false },
    },
  },
};

export default config;
