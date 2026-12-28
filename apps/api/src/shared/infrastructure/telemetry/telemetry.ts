import type { IncomingMessage } from "node:http";
import { createRequire } from "node:module";
import { context, metrics, propagation, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import {
  CompositePropagator,
  W3CBaggagePropagator,
  W3CTraceContextPropagator,
} from "@opentelemetry/core";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-proto";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { registerInstrumentations } from "@opentelemetry/instrumentation";
import {
  ExpressInstrumentation,
  ExpressLayerType,
} from "@opentelemetry/instrumentation-express";
import { GraphQLInstrumentation } from "@opentelemetry/instrumentation-graphql";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  MeterProvider,
  type MetricReader,
  PeriodicExportingMetricReader,
} from "@opentelemetry/sdk-metrics";
import {
  BatchSpanProcessor,
  type SpanExporter,
  TracerProvider,
} from "@opentelemetry/sdk-trace";
import { z } from "zod";

import {
  API_GLOBAL_PREFIX,
  HEALTH_CONTROLLER_PATH,
} from "#src/shared/api-routes";
import { nameRequestSpanAfterOperation } from "#src/shared/graphql-operation-names";
import { exportingAllowedAttributesOnly } from "./allowed-attributes";

export const serviceNamespace = "restaurant-activation-cockpit";

export type Telemetry = {
  // Sends what is buffered: the API calls it when it shuts down, a test before it reads the spans.
  readonly flush: () => Promise<void>;
  readonly shutdown: () => Promise<void>;
};

const noTelemetry: Telemetry = {
  flush: () => Promise.resolve(),
  shutdown: () => Promise.resolve(),
};

const healthRoutePrefix = `/${API_GLOBAL_PREFIX}/${HEALTH_CONTROLLER_PATH}`;

// Render probes the health routes every few seconds: their spans would drown the others.
const isHealthProbe = (request: IncomingMessage): boolean =>
  request.url?.startsWith(healthRoutePrefix) ?? false;

const createApiInstrumentations = () => [
  new HttpInstrumentation({
    ignoreIncomingRequestHook: isHealthProbe,
    // A request the API received, not one it sent: those have no headers yet.
    applyCustomAttributesOnSpan: (span, request) => {
      if ("headers" in request) {
        nameRequestSpanAfterOperation(span, request);
      }
    },
  }),
  // Names the request's span after its route; a span per middleware would only add noise.
  new ExpressInstrumentation({
    ignoreLayersType: [
      ExpressLayerType.MIDDLEWARE,
      ExpressLayerType.REQUEST_HANDLER,
      ExpressLayerType.ROUTER,
    ],
  }),
  // Parse, validate and execute: a span per resolved field would outnumber the rest. Values stay
  // out of the spans even before the allowlist: the document is masked.
  new GraphQLInstrumentation({ allowValues: false, ignoreResolveSpans: true }),
  new PgInstrumentation({ enhancedDatabaseReporting: false }),
];

// Starts the OpenTelemetry SDK. Call it before the traced libraries are loaded: the
// instrumentations patch them as they are required.
export const startTelemetry = ({
  serviceName,
  environment,
  traceExporter,
  metricReader,
  instrument = "api",
}: {
  readonly serviceName: string;
  readonly environment: string;
  readonly traceExporter: SpanExporter;
  readonly metricReader?: MetricReader;
  // The nightly batch report creates its spans itself: it patches no library.
  readonly instrument?: "api" | "nothing";
}): Telemetry => {
  const resource = resourceFromAttributes({
    "service.name": serviceName,
    "service.namespace": serviceNamespace,
    "deployment.environment.name": environment,
  });
  const exporter = exportingAllowedAttributesOnly(traceExporter);
  const tracerProvider = new TracerProvider({
    resource,
    spanProcessors: [new BatchSpanProcessor({ exporter })],
  });
  const meterProvider = new MeterProvider({
    resource,
    readers: metricReader === undefined ? [] : [metricReader],
  });

  context.setGlobalContextManager(
    new AsyncLocalStorageContextManager().enable(),
  );
  propagation.setGlobalPropagator(
    new CompositePropagator({
      propagators: [
        new W3CTraceContextPropagator(),
        new W3CBaggagePropagator(),
      ],
    }),
  );
  trace.setGlobalTracerProvider(tracerProvider);
  metrics.setGlobalMeterProvider(meterProvider);

  if (instrument === "api") {
    registerInstrumentations({
      tracerProvider,
      meterProvider,
      instrumentations: createApiInstrumentations(),
    });
    // NestJS is ESM only and imports express, which the instrumentation patches only when it is
    // required: requiring Nest's own copy first patches the instance Nest then imports.
    const nestExpress = createRequire(__filename).resolve(
      "@nestjs/platform-express",
    );
    createRequire(nestExpress)("express");
  }

  return {
    flush: async () => {
      await Promise.all([
        tracerProvider.forceFlush(),
        meterProvider.forceFlush(),
      ]);
    },
    shutdown: async () => {
      await Promise.all([tracerProvider.shutdown(), meterProvider.shutdown()]);
    },
  };
};

const emptyToUndefined = (value: unknown): unknown =>
  value === "" ? undefined : value;

// The exporters read the standard variables themselves (OTEL_EXPORTER_OTLP_HEADERS carries the
// credentials): the endpoint only decides whether telemetry is on. Unset in development and tests.
const telemetryEnvironmentSchema = z.object({
  OTEL_EXPORTER_OTLP_ENDPOINT: z.preprocess(
    emptyToUndefined,
    z.url({ error: "Must be an https:// URL" }).optional(),
  ),
  NODE_ENV: z.string().default("development"),
});

// Telemetry as production runs it: OTLP to Grafana Cloud when an endpoint is set, nothing otherwise.
export const startTelemetryFromEnvironment = ({
  serviceName,
  instrument,
  // biome-ignore lint/style/noProcessEnv: telemetry starts before Nest, so before AppConfig exists.
  environment: variables = process.env,
}: {
  readonly serviceName: string;
  readonly instrument?: "api" | "nothing";
  readonly environment?: Record<string, string | undefined>;
}): Telemetry => {
  const result = telemetryEnvironmentSchema.safeParse(variables);

  if (!result.success) {
    // The path and our message only, never the rejected value.
    throw new Error(
      `Invalid telemetry configuration: ${result.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ")}`,
    );
  }

  if (result.data.OTEL_EXPORTER_OTLP_ENDPOINT === undefined) {
    return noTelemetry;
  }

  return startTelemetry({
    serviceName,
    environment: result.data.NODE_ENV,
    traceExporter: new OTLPTraceExporter(),
    metricReader: new PeriodicExportingMetricReader({
      exporter: new OTLPMetricExporter(),
    }),
    ...(instrument === undefined ? {} : { instrument }),
  });
};
