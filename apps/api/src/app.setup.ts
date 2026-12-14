import type { NestExpressApplication } from "@nestjs/platform-express";
import { maximumImportBodyBytes } from "@workspace/ingestion-contract/import-batch";
import helmet from "helmet";
import { Logger } from "nestjs-pino";

import { API_GLOBAL_PREFIX } from "./shared/presentation/api-routes";

// No CORS: the browser reaches the API through the Netlify proxy, on the same origin (ADR 0002).
export const configureApp = ({
  app,
}: {
  readonly app: NestExpressApplication;
}): void => {
  app.useLogger(app.get(Logger));
  app.use(helmet());
  // The imports are the only bodies the API reads: the contract owns their size.
  app.useBodyParser("json", { limit: maximumImportBodyBytes });
  app.setGlobalPrefix(API_GLOBAL_PREFIX);
  app.enableShutdownHooks();
};
