import { SpanKind } from "@opentelemetry/api";
import { InMemorySpanExporter } from "@opentelemetry/sdk-trace";

import { startTelemetry } from "#src/shared/infrastructure/telemetry/telemetry";

// Imported first by a test file, before the system under test: the instrumentations patch http,
// express and graphql as the API loads them. The spans land here instead of Grafana Cloud, through
// the same allowlist.
const exporter = new InMemorySpanExporter();

const telemetry = startTelemetry({
  serviceName: "api",
  environment: "test",
  traceExporter: exporter,
});

const finishedSpans = async () => {
  await telemetry.flush();

  return exporter.getFinishedSpans();
};

export type ExportedSpan = {
  readonly name: string;
  readonly attributes: Readonly<Record<string, unknown>>;
};

// Everything Grafana Cloud would receive, spans of the test client included.
export const exportedSpans = async (): Promise<ReadonlyArray<unknown>> =>
  (await finishedSpans()).map((span) => ({
    name: span.name,
    attributes: span.attributes,
    status: span.status,
    events: span.events,
    links: span.links,
  }));

// The span of each request the API answered.
export const requestSpans = async (): Promise<ReadonlyArray<ExportedSpan>> =>
  (await finishedSpans())
    .filter(({ kind }) => kind === SpanKind.SERVER)
    .map(({ name, attributes }) => ({ name, attributes }));

// Flushes first: a span still buffered would otherwise land in the next test.
export const forgetExportedSpans = async (): Promise<void> => {
  await telemetry.flush();
  exporter.reset();
};
