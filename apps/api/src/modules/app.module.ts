import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";

import {
  type AppConfigService,
  validateAppConfig,
} from "#src/config/app.config";
import { DatabaseModule } from "#src/shared/infrastructure/database/database.module";
import { LoggerModule } from "#src/shared/infrastructure/logging/logger.module";
import { SharedModule } from "#src/shared/infrastructure/shared.module";
import { HttpExceptionFilter } from "#src/shared/presentation/http-exception.filter";
import { HealthController } from "./health/presentation/health.controller";
import { IngestionModule } from "./ingestion/ingestion.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: process.env.NODE_ENV === "test",
      validate: validateAppConfig,
      // Every value comes from the validated schema: a setting it left undefined never falls back to raw process.env.
      skipProcessEnv: true,
    }),
    LoggerModule,
    SharedModule,
    DatabaseModule,
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: AppConfigService) => [
        {
          ttl: configService.get("API_RATE_LIMIT_TTL_MS", { infer: true }),
          limit: configService.get("API_RATE_LIMIT_LIMIT", { infer: true }),
        },
      ],
    }),
    IngestionModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
