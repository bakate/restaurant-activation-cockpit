// First: the SDK patches the libraries the system under test loads.
import "./exported-spans";

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createSystemUnderTest,
  type SystemUnderTest,
} from "./create-system-under-test";
import {
  exportedSpans,
  forgetExportedSpans,
  requestSpans,
} from "./exported-spans";

let system: SystemUnderTest;

beforeEach(async () => {
  system = await createSystemUnderTest();
  await forgetExportedSpans();
});

afterEach(async () => {
  await system.close();
});

describe("Tracing the API", () => {
  it("Given the cockpit runs a named GraphQL operation, when the API answers, then the request's span carries the operation's name", async () => {
    await system.queryGraphQL({
      query: "query Personas { personas { id } }",
      persona: "account-manager-01",
    });

    expect(await requestSpans()).toEqual([
      {
        name: "query Personas",
        attributes: expect.objectContaining({
          "http.route": "/api/graphql",
          "http.response.status_code": 200,
          "graphql.operation.type": "query",
          "graphql.operation.name": "Personas",
        }),
      },
    ]);
  });

  it("Given a source sends an import, when the API ingests it, then the request's span carries the import's route", async () => {
    await system.importCrm([
      {
        idempotencyKey: "crm-cancellation:CRM-1",
        type: "contract-cancelled",
        crmAccountId: "CRM-1",
        cancelledOn: "2027-03-01",
      },
    ]);

    expect(await requestSpans()).toEqual([
      {
        name: "POST /api/ingestion/crm-imports",
        attributes: expect.objectContaining({
          "http.route": "/api/ingestion/crm-imports",
          "http.response.status_code": 201,
        }),
      },
    ]);
  });

  it("Given Render probes the API's liveness, when the API answers, then no span is sent", async () => {
    await system.checkLiveness();

    expect(await requestSpans()).toEqual([]);
  });

  it("Given an account manager records a follow-up with a note, when the API traces it, then no span carries the note, the account manager or the caller's address and browser", async () => {
    const note = "Spoke to Jeanne Martin, reachable on 06 12 34 56 78";
    const callerAddress = "203.0.113.7";
    const browser = "Mozilla/5.0 (Macintosh) TraceCanary/1.0";

    await system
      .queryGraphQL({
        // The note inline, as a literal of the document: no variable to leave out.
        query: `mutation RecordFollowUp {
          recordFollowUp(input: { restaurantId: "BO-1", type: CALL, outcome: REACHED, note: ${JSON.stringify(note)} }) {
            __typename
          }
        }`,
        persona: "account-manager-01",
      })
      .set("X-Forwarded-For", callerAddress)
      .set("User-Agent", browser);

    const sent = JSON.stringify(await exportedSpans());

    expect((await requestSpans()).map(({ name }) => name)).toEqual([
      "mutation RecordFollowUp",
    ]);
    expect(sent).not.toContain("Jeanne");
    expect(sent).not.toContain("06 12 34 56 78");
    expect(sent).not.toContain("account-manager-01");
    expect(sent).not.toContain(callerAddress);
    expect(sent).not.toContain("TraceCanary");
  });
});
