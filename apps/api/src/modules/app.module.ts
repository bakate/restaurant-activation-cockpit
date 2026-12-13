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
      // Without it, a setting the schema left undefined falls back to the raw process.env value (an empty DATABASE_URL, say).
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
