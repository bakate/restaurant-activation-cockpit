import { afterEach, describe, expect, it } from "vitest";

import { REQUEST_ID_HEADER } from "#src/shared/infrastructure/logging/request-id";
import {
  PROBLEM_JSON_MEDIA_TYPE,
  requestProblems,
  serverProblems,
} from "#src/shared/presentation/problem-details";
import {
  createSystemUnderTest,
  type SystemUnderTest,
} from "./create-system-under-test";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("Health HTTP API", () => {
  let system: SystemUnderTest;

  afterEach(async () => {
    await system.close();
  });

  it("Given the configured database, when readiness is checked, then the API reports the database state", async () => {
    system = await createSystemUnderTest();

    const response = await system.checkReadiness();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok", database: system.database });
  });

  it.runIf(process.env.DATABASE_URL !== "")(
    "Given the database closed the idle connections, when readiness is checked, then the API reconnects",
    async () => {
      system = await createSystemUnderTest();
      await system.checkReadiness();
      await system.closeIdleDatabaseConnections();

      const response = await system.checkReadiness();

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ status: "ok", database: "up" });
    },
  );

  it("Given an unreachable database, when readiness is checked, then the API answers an unavailable problem", async () => {
    system = await createSystemUnderTest({ database: "unreachable" });

    const response = await system.checkReadiness();

    expect(response.status).toBe(503);
    expect(response.headers["content-type"]).toContain(PROBLEM_JSON_MEDIA_TYPE);
    expect(response.body).toMatchObject({
      type: serverProblems.unavailable.type,
      status: 503,
    });
  });

  it("Given an unreachable database, when liveness is checked, then the process still reports ok", async () => {
    system = await createSystemUnderTest({ database: "unreachable" });

    const response = await system.checkLiveness();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("Given a caller request id, when liveness is checked, then the same id is returned", async () => {
    system = await createSystemUnderTest();

    const response = await system.checkLiveness({ requestId: "trace-me-123" });

    expect(response.headers[REQUEST_ID_HEADER]).toBe("trace-me-123");
  });

  it("Given an unsafe request id, when liveness is checked, then a generated id replaces it", async () => {
    system = await createSystemUnderTest();

    const response = await system.checkLiveness({
      requestId: `forged\tlevel=fatal ${"x".repeat(200)}`,
    });

    expect(response.headers[REQUEST_ID_HEADER]).toMatch(uuidPattern);
  });

  it("Given an unknown route, when it is requested, then the API answers a not-found problem", async () => {
    system = await createSystemUnderTest();

    const response = await system.requestUnknownRoute();

    expect(response.status).toBe(404);
    expect(response.headers["content-type"]).toContain(PROBLEM_JSON_MEDIA_TYPE);
    expect(response.body).toMatchObject({
      type: requestProblems.notFound.type,
      status: 404,
    });
  });
});
