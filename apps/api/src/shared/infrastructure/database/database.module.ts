import {
  Global,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import type { AppConfigService } from "#src/config/app.config";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export const DATABASE_POOL = Symbol("DATABASE_POOL");
export const DATABASE = Symbol("DATABASE");

@Global()
@Module({
  providers: [
    {
      provide: DATABASE_POOL,
      inject: [ConfigService],
      useFactory: (configService: AppConfigService): Pool => {
        const pool = new Pool({
          connectionString: configService.get("DATABASE_URL", { infer: true }),
          max: configService.get("DATABASE_POOL_MAX", { infer: true }),
        });

        // Neon suspends an idle compute and closes its connections. Without a listener, the
        // pool's "error" event on an idle client would crash the process.
        pool.on("error", (error) => {
          new Logger("Database").warn(
            `An idle database connection was closed: ${error.message}`,
          );
        });

        return pool;
      },
    },
    {
      provide: DATABASE,
      inject: [DATABASE_POOL],
      useFactory: (pool: Pool): Database => drizzle(pool, { schema }),
    },
  ],
  exports: [DATABASE_POOL, DATABASE],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DATABASE_POOL) private readonly pool: Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
