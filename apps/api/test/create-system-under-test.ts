import "reflect-metadata";

import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import {
  type CrmSignatureRecord,
  crmImportsPath,
} from "@workspace/ingestion-contract/crm-import";
import { Client, Pool } from "pg";
import request from "supertest";

import { configureApp } from "#src/app.setup";
import { AppModule } from "#src/modules/app.module";
import { DATABASE_POOL } from "#src/shared/infrastructure/database/database.module";
import { REQUEST_ID_HEADER } from "#src/shared/infrastructure/logging/request-id";
import {
  API_GLOBAL_PREFIX,
  HEALTH_CONTROLLER_PATH,
} from "#src/shared/presentation/api-routes";

const healthRoute = `/${API_GLOBAL_PREFIX}/${HEALTH_CONTROLLER_PATH}`;
const crmImportsRoute = `/${API_GLOBAL_PREFIX}/${crmImportsPath}`;

const idleConnectionPollMs = 10;

// Port 1 is reserved and never listens: the connection is refused at once.
const unreachableDatabaseUrl = "postgres://app:app@127.0.0.1:1/app";

export const createSystemUnderTest = async ({
  database = "configured",
}: {
  readonly database?: "configured" | "unreachable";
} = {}) => {
  const builder = Test.createTestingModule({ imports: [AppModule] });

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

  return {
    checkReadiness: () => http().get(healthRoute),
    checkLiveness: ({ requestId }: { readonly requestId?: string } = {}) =>
      requestId === undefined
        ? http().get(`${healthRoute}/live`)
        : http().get(`${healthRoute}/live`).set(REQUEST_ID_HEADER, requestId),
    // Does what Neon does when it suspends its compute: the server closes the pool's idle connections.
    closeIdleDatabaseConnections: async () => {
      const admin = new Client({ connectionString: process.env.DATABASE_URL });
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
    importCrm: (records: ReadonlyArray<CrmSignatureRecord | object>) =>
      http().post(crmImportsRoute).send({ records }),
    sendCrmImportBody: (body: object) =>
      http().post(crmImportsRoute).send(body),
    // dbt reads the raw schema: what lands there is the observable outcome of an import.
    storedCrmRecords: async () => {
      const { rows } = await pool.query<{
        idempotencyKey: string;
        payload: Record<string, unknown>;
      }>(
        `SELECT idempotency_key AS "idempotencyKey", payload FROM raw.import_records
         WHERE source = 'crm' ORDER BY idempotency_key`,
      );

      return rows;
    },
    countImportBatches: async () => {
      const { rows } = await pool.query<{ count: number }>(
        "SELECT count(*)::int AS count FROM raw.import_batches",
      );

      return rows[0]?.count;
    },
    requestUnknownRoute: () => http().get(`/${API_GLOBAL_PREFIX}/unknown`),
    close: () => app.close(),
  };
};

export type SystemUnderTest = Awaited<ReturnType<typeof createSystemUnderTest>>;
