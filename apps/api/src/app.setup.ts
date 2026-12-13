import type { INestApplication } from "@nestjs/common";
import helmet from "helmet";
import { Logger } from "nestjs-pino";

import { API_GLOBAL_PREFIX } from "./shared/presentation/api-routes";

// No CORS: the browser reaches the API through the Netlify proxy, on the same origin (ADR 0002).
export const configureApp = ({
  app,
}: {
  readonly app: INestApplication;
}): void => {
  app.useLogger(app.get(Logger));
  app.use(helmet());
  app.setGlobalPrefix(API_GLOBAL_PREFIX);
  app.enableShutdownHooks();
};
