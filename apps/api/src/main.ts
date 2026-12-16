import "reflect-metadata";
// First: the SDK patches the libraries the imports below load.
import "./instrumentation";

import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Logger } from "nestjs-pino";

import { configureApp } from "./app.setup";
import type { AppConfigService } from "./config/app.config";
import { AppModule } from "./modules/app.module";
import { API_GLOBAL_PREFIX } from "./shared/presentation/api-routes";

const bootstrap = async (): Promise<void> => {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  const configService: AppConfigService = app.get(ConfigService);
  const port = configService.get("PORT", { infer: true });

  configureApp({ app });
  await app.listen(port);

  app
    .get(Logger)
    .log(`API listening on http://localhost:${port}/${API_GLOBAL_PREFIX}`);
};

void bootstrap();
