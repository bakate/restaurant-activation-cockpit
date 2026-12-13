import "reflect-metadata";

import { Test } from "@nestjs/testing";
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
  const app = moduleRef.createNestApplication({ bufferLogs: true });
  configureApp({ app });
  await app.init();

  const pool = app.get<Pool | null>(DATABASE_POOL);
  const http = () => request(app.getHttpServer());

  return {
    database: pool === null ? "disabled" : "up",
    checkReadiness: () => http().get(healthRoute),
    checkLiveness: ({ requestId }: { readonly requestId?: string } = {}) =>
      requestId === undefined
        ? http().get(`${healthRoute}/live`)
        : http().get(`${healthRoute}/live`).set(REQUEST_ID_HEADER, requestId),
    // Does what Neon does when it suspends its compute: the server closes the pool's idle connections.
    closeIdleDatabaseConnections: async () => {
      if (pool === null) {
        throw new Error("The system has no database to close connections of.");
      }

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
    requestUnknownRoute: () => http().get(`/${API_GLOBAL_PREFIX}/unknown`),
    close: () => app.close(),
  };
};

export type SystemUnderTest = Awaited<ReturnType<typeof createSystemUnderTest>>;
