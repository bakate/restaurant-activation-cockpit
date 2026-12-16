import type { Attributes } from "@opentelemetry/api";
import type { ExportResult } from "@opentelemetry/core";
import type {
  ReadableSpan,
  SpanExporter,
  TimedEvent,
} from "@opentelemetry/sdk-trace";

// The only attributes that leave the process. An allowlist, not a denylist: an instrumentation that
// starts recording the caller's address, a user agent or a GraphQL document with a follow-up's note
// in it sends nothing until its attribute is named here (ADR 0007).
const allowedAttributeKeys: ReadonlySet<string> = new Set([
  // HTTP server spans: the route template, never the URL a caller typed.
  "http.request.method",
  "http.route",
  "http.response.status_code",
  "url.scheme",
  "network.protocol.version",
  "error.type",
  // GraphQL: the operation, never the document or its variables.
  "graphql.operation.name",
  "graphql.operation.type",
  // PostgreSQL: which database and statement kind, never the statement or its values.
  "db.system.name",
  "db.namespace",
  "db.operation.name",
  "db.collection.name",
  // Exceptions: the type only, a message may quote the value that failed.
  "exception.type",
  // The nightly batch.
  "nightly_batch.day",
  "nightly_batch.step",
  "nightly_batch.outcome",
]);

const keepAllowedAttributes = (attributes: Attributes): Attributes =>
  Object.fromEntries(
    Object.entries(attributes).filter(([key]) => allowedAttributeKeys.has(key)),
  );

const withAllowedAttributes = (event: TimedEvent): TimedEvent => ({
  ...event,
  ...(event.attributes === undefined
    ? {}
    : { attributes: keepAllowedAttributes(event.attributes) }),
});

const withAllowedAttributesOnly = (span: ReadableSpan): ReadableSpan => ({
  name: span.name,
  kind: span.kind,
  spanContext: () => span.spanContext(),
  ...(span.parentSpanContext === undefined
    ? {}
    : { parentSpanContext: span.parentSpanContext }),
  startTime: span.startTime,
  endTime: span.endTime,
  // The code only: an error's message may quote the value that failed.
  status: { code: span.status.code },
  attributes: keepAllowedAttributes(span.attributes),
  links: span.links.map((link) => ({
    ...link,
    ...(link.attributes === undefined
      ? {}
      : { attributes: keepAllowedAttributes(link.attributes) }),
  })),
  events: span.events.map(withAllowedAttributes),
  duration: span.duration,
  ended: span.ended,
  resource: span.resource,
  instrumentationScope: span.instrumentationScope,
  droppedAttributesCount: span.droppedAttributesCount,
  droppedEventsCount: span.droppedEventsCount,
  droppedLinksCount: span.droppedLinksCount,
});

// Wraps the exporter that sends the spans: whatever an instrumentation recorded, only the allowed
// attributes reach it.
export const exportingAllowedAttributesOnly = (
  exporter: SpanExporter,
): SpanExporter => ({
  export: (
    spans: Array<ReadableSpan>,
    resultCallback: (result: ExportResult) => void,
  ) => exporter.export(spans.map(withAllowedAttributesOnly), resultCallback),
  shutdown: () => exporter.shutdown(),
  ...(exporter.forceFlush === undefined
    ? {}
    : { forceFlush: () => exporter.forceFlush?.() ?? Promise.resolve() }),
});
