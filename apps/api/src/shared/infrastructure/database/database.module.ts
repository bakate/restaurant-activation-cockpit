import {
  Global,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Pool } from "pg";

import type { AppConfigService } from "#src/config/app.config";

export const DATABASE_POOL = Symbol("DATABASE_POOL");

@Global()
@Module({
  providers: [
    {
      provide: DATABASE_POOL,
      inject: [ConfigService],
      useFactory: (configService: AppConfigService): Pool | null => {
        const connectionString = configService.get("DATABASE_URL", {
          infer: true,
        });

        if (connectionString === undefined) {
          new Logger("Database").log(
            "No DATABASE_URL: the API runs without a database.",
          );
          return null;
        }

        const pool = new Pool({
          connectionString,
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
  ],
  exports: [DATABASE_POOL],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DATABASE_POOL) private readonly pool: Pool | null) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool?.end();
  }
}
