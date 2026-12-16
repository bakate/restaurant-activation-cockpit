import { buildSchema, parse, validate } from "graphql";
import { describe, expect, it } from "vitest";

import { createGraphQLOptions, maximumQueryDepth } from "./graphql-options";

describe("GraphQL options", () => {
  it("Given production, when the GraphQL options are built, then introspection is off and the schema is never written", () => {
    const options = createGraphQLOptions({
      isProduction: true,
      schemaFile: "schema.gql",
    });

    expect(options.introspection).toBe(false);
    expect(options.autoSchemaFile).toBe(true);
  });

  it("Given development, when the GraphQL options are built, then introspection is on and the SDL is written for review", () => {
    const options = createGraphQLOptions({
      isProduction: false,
      schemaFile: "schema.gql",
    });

    expect(options.introspection).toBe(true);
    expect(options.autoSchemaFile).toBe("schema.gql");
  });
});

// The cockpit's schema is 4 levels deep at most: a recursive one shows the limit at work.
const recursiveSchema = buildSchema(`
  type Restaurant { name: String, similar: Restaurant }
  type Query { restaurant: Restaurant }
`);

const nested = (depth: number): string =>
  depth === 0 ? "name" : `similar { ${nested(depth - 1)} }`;

const depthErrorsOf = (depth: number) =>
  validate(
    recursiveSchema,
    parse(`{ restaurant { ${nested(depth)} } }`),
    createGraphQLOptions({ isProduction: true, schemaFile: "schema.gql" })
      .validationRules,
  );

describe("Query depth", () => {
  it("Given a query as deep as the limit, when it is validated, then it passes", () => {
    expect(depthErrorsOf(maximumQueryDepth - 1)).toEqual([]);
  });

  it("Given a query deeper than the limit, when it is validated, then it is rejected before it runs", () => {
    expect(
      depthErrorsOf(maximumQueryDepth).map(({ message }) => message),
    ).toEqual([expect.stringMatching(/exceeds maximum operation depth/)]);
  });
});
