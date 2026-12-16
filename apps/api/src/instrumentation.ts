import { startTelemetryFromEnvironment } from "./shared/infrastructure/telemetry/telemetry";

// Imported first by main.ts: the instrumentations patch http, express, graphql and pg as they are
// required, so the SDK starts before any of them is loaded.
export const apiTelemetry = startTelemetryFromEnvironment({
  serviceName: "api",
});
