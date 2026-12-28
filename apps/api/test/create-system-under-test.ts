import "reflect-metadata";

import { ConfigService } from "@nestjs/config";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import {
  type BackOfficeEventRecord,
  backOfficeEventsPath,
} from "@workspace/ingestion-contract/back-office-event";
import {
  type BookingRecord,
  bookingsPath,
} from "@workspace/ingestion-contract/booking";
import {
  type CrmRecord,
  crmImportsPath,
} from "@workspace/ingestion-contract/crm-import";
import type { IngestionSource } from "@workspace/ingestion-contract/import-batch";
import { Client, Pool } from "pg";
import request from "supertest";
import { vi } from "vitest";

import { configureApp } from "#src/app.setup";
import { validateAppConfig } from "#src/config/app.config";
import { DRAFT_WRITER } from "#src/modules/activation/application/ports/draft-writer.port";
import { AppModule } from "#src/modules/app.module";
import {
  API_GLOBAL_PREFIX,
  HEALTH_CONTROLLER_PATH,
} from "#src/shared/api-routes";
import { CLOCK } from "#src/shared/application/ports/clock";
import { createTestClock } from "#src/shared/application/testing/test-clock";
import { DATABASE_POOL } from "#src/shared/infrastructure/database/database.module";
import { REQUEST_ID_HEADER } from "#src/shared/infrastructure/logging/request-id";
import { PERSONA_HEADER } from "#src/shared/presentation/graphql/graphql-context";
import { createRecordingDraftWriter } from "./recording-draft-writer";
import { testDatabaseUrl } from "./test-database-url";

const healthRoute = `/${API_GLOBAL_PREFIX}/${HEALTH_CONTROLLER_PATH}`;
const crmImportsRoute = `/${API_GLOBAL_PREFIX}/${crmImportsPath}`;
const backOfficeEventsRoute = `/${API_GLOBAL_PREFIX}/${backOfficeEventsPath}`;
const bookingsRoute = `/${API_GLOBAL_PREFIX}/${bookingsPath}`;
const graphqlRoute = `/${API_GLOBAL_PREFIX}/graphql`;

export type GraphQLRequest = {
  readonly query: string;
  readonly variables?: Record<string, unknown>;
  // The persona picked on the demo login; none sends no header.
  readonly persona?: string | undefined;
};

const idleConnectionPollMs = 10;

// Port 1 is reserved and never listens: the connection is refused at once.
const unreachableDatabaseUrl = "postgres://app:app@127.0.0.1:1/app";

export const createSystemUnderTest = async ({
  database = "configured",
  environment = "test",
}: {
  readonly database?: "configured" | "unreachable";
  // Production turns off what only development needs, such as introspection.
  readonly environment?: "test" | "production";
} = {}) => {
  // Injected like the system clock: a test sets the instant ingestion receives its records at.
  const clock = createTestClock({
    now: Temporal.Instant.from("2027-03-02T06:00:00Z"),
  });
  // Always the stub, even with a MISTRAL_API_KEY in the environment: CI never calls Mistral.
  const draftWriter = createRecordingDraftWriter();
  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CLOCK)
    .useValue(clock)
    .overrideProvider(DRAFT_WRITER)
    .useValue(draftWriter.writer);

  if (environment === "production") {
    builder.overrideProvider(ConfigService).useValue(
      new ConfigService({
        // biome-ignore lint/style/noProcessEnv: the configuration production would validate, on the test database.
        ...validateAppConfig(process.env),
        NODE_ENV: "production",
      }),
    );
  }

  if (database === "unreachable") {
    builder.overrideProvider(DATABASE_POOL).useValue(
      new Pool({
        connectionString: unreachableDatabaseUrl,
        connectionTimeoutMillis: 1_000,
      }),
    );
  }

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bufferLogs: true,
  });
  configureApp({ app });
  await app.init();

  const pool = app.get<Pool>(DATABASE_POOL);
  const http = () => request(app.getHttpServer());

  if (database === "configured") {
    await pool.query("TRUNCATE TABLE raw.import_records, raw.import_batches");
  }

  // dbt reads the raw schema: what lands there is the observable outcome of an import.
  const storedRecordsOf = async (source: IngestionSource) => {
    const { rows } = await pool.query<{
      idempotencyKey: string;
      payload: Record<string, unknown>;
    }>(
      `SELECT idempotency_key AS "idempotencyKey", payload FROM raw.import_records
       WHERE source = $1 ORDER BY idempotency_key`,
      [source],
    );

    return rows;
  };

  return {
    setClock: (now: string) => clock.setNow(Temporal.Instant.from(now)),
    checkReadiness: () => http().get(healthRoute),
    checkLiveness: ({ requestId }: { readonly requestId?: string } = {}) =>
      requestId === undefined
        ? http().get(`${healthRoute}/live`)
        : http().get(`${healthRoute}/live`).set(REQUEST_ID_HEADER, requestId),
    // Does what Neon does when it suspends its compute: the server closes the pool's idle connections.
    closeIdleDatabaseConnections: async () => {
      const admin = new Client({ connectionString: testDatabaseUrl });
      await admin.connect();
      await admin.query(
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()",
      );
      await admin.end();

      while (pool.idleCount > 0) {
        await new Promise((resolve) =>
          setTimeout(resolve, idleConnectionPollMs),
        );
      }
    },
    importCrm: (records: ReadonlyArray<CrmRecord | object>) =>
      http().post(crmImportsRoute).send({ records }),
    sendCrmImportBody: (body: object) =>
      http().post(crmImportsRoute).send(body),
    sendBackOfficeEvents: (
      records: ReadonlyArray<BackOfficeEventRecord | object>,
    ) => http().post(backOfficeEventsRoute).send({ records }),
    sendBookings: (records: ReadonlyArray<BookingRecord | object>) =>
      http().post(bookingsRoute).send({ records }),
    storedCrmRecords: () => storedRecordsOf("crm"),
    storedBackOfficeEvents: () => storedRecordsOf("back-office"),
    storedBookings: () => storedRecordsOf("bookings"),
    countImportBatches: async () => {
      const { rows } = await pool.query<{ count: number }>(
        "SELECT count(*)::int AS count FROM raw.import_batches",
      );

      return rows[0]?.count;
    },
    queryGraphQL: ({ query, variables, persona }: GraphQLRequest) => {
      const post = http().post(graphqlRoute).send({ query, variables });

      return persona === undefined ? post : post.set(PERSONA_HEADER, persona);
    },
    // How many statements reach the database while the action runs: one per query, not per row.
    countDatabaseQueries: async (action: () => Promise<unknown>) => {
      const query = vi.spyOn(pool, "query");
      try {
        await action();

        return query.mock.calls.length;
      } finally {
        query.mockRestore();
      }
    },
    // What the AI received to write each draft, and how it answers the next ones.
    factsSentToDraftWriter: draftWriter.receivedFacts,
    draftWriterAnswersWith: draftWriter.answerWith,
    draftWriterFails: draftWriter.fail,
    requestUnknownRoute: () => http().get(`/${API_GLOBAL_PREFIX}/unknown`),
    close: () => app.close(),
  };
};

export type SystemUnderTest = Awaited<ReturnType<typeof createSystemUnderTest>>;
