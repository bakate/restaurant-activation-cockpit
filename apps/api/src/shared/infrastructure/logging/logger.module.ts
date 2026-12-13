import type { IncomingMessage, ServerResponse } from "node:http";
import { ConfigService } from "@nestjs/config";
import { LoggerModule as PinoLoggerModule } from "nestjs-pino";

import type { AppConfigService } from "#src/config/app.config";
import {
  API_GLOBAL_PREFIX,
  HEALTH_CONTROLLER_PATH,
} from "#src/shared/presentation/api-routes";
import { REQUEST_ID_HEADER, resolveRequestId } from "./request-id";

const healthRoutePrefix = `/${API_GLOBAL_PREFIX}/${HEALTH_CONTROLLER_PATH}`;

export const LoggerModule = PinoLoggerModule.forRootAsync({
  inject: [ConfigService],
  useFactory: (configService: AppConfigService) => {
    const isProduction =
      configService.get("NODE_ENV", { infer: true }) === "production";

    return {
      pinoHttp: {
        level: configService.get("LOG_LEVEL", { infer: true }),
        genReqId: (request: IncomingMessage, response: ServerResponse) => {
          const requestId = resolveRequestId(
            request.headers[REQUEST_ID_HEADER],
          );

          response.setHeader(REQUEST_ID_HEADER, requestId);
          return requestId;
        },
        customProps: (request: IncomingMessage) => ({
          requestId: request.id,
        }),
        // Headers may carry tokens or cookies: log the method, URL and status only.
        serializers: {
          req: (request: { method: string; url: string }) => ({
            method: request.method,
            url: request.url,
          }),
          res: (response: { statusCode: number }) => ({
            statusCode: response.statusCode,
          }),
        },
        // Render probes the health routes every few seconds: they would drown the other logs.
        autoLogging: {
          ignore: (request: IncomingMessage) =>
            request.url?.startsWith(healthRoutePrefix) ?? false,
        },
        ...(isProduction
          ? {}
          : {
              transport: {
                target: "pino-pretty",
                options: { singleLine: true },
              },
            }),
      },
    };
  },
});
