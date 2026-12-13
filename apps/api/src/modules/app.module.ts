import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_FILTER } from "@nestjs/core";

import { validateAppConfig } from "#src/config/app.config";
import { DatabaseModule } from "#src/shared/infrastructure/database/database.module";
import { LoggerModule } from "#src/shared/infrastructure/logging/logger.module";
import { HttpExceptionFilter } from "#src/shared/presentation/http-exception.filter";
import { HealthController } from "./health/presentation/health.controller";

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
    DatabaseModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
  ],
})
export class AppModule {}
