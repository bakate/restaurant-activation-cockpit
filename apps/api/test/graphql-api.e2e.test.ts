import { afterEach, describe, expect, it } from "vitest";

import {
  createSystemUnderTest,
  type SystemUnderTest,
} from "./create-system-under-test";

// What a client may learn of the graph: the cockpit's types come from the committed SDL, so
// production has no reason to describe itself to anyone.
const introspectionQuery = "query { __schema { queryType { name } } }";

let system: SystemUnderTest | undefined;

afterEach(async () => {
  await system?.close();
  system = undefined;
});

describe("GraphQL API", () => {
  it("Given the API in production, when a client asks for the schema, then it is refused", async () => {
    system = await createSystemUnderTest({ environment: "production" });

    const { body } = await system.queryGraphQL({
      query: introspectionQuery,
      persona: "account-manager-01",
    });

    expect(body.data).toBeUndefined();
    expect(body.errors[0].extensions.code).toBe("GRAPHQL_VALIDATION_FAILED");
    expect(body.errors[0].message).toContain("introspection");
  });

  it("Given the API outside production, when a client asks for the schema, then it answers, for the codegen and the tools", async () => {
    system = await createSystemUnderTest();

    const { body } = await system.queryGraphQL({
      query: introspectionQuery,
      persona: "account-manager-01",
    });

    expect(body.errors).toBeUndefined();
    expect(body.data).toEqual({ __schema: { queryType: { name: "Query" } } });
  });
});
