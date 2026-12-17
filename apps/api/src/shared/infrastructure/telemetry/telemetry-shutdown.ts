import { Injectable, type OnApplicationShutdown } from "@nestjs/common";

import { apiTelemetry } from "#src/instrumentation";

// Flushes the spans and metrics still buffered when the API stops: Render stops it on each deploy,
// and the free plan puts it to sleep after 15 minutes without a request.
@Injectable()
export class TelemetryShutdown implements OnApplicationShutdown {
  onApplicationShutdown(): Promise<void> {
    return apiTelemetry.flush();
  }
}
