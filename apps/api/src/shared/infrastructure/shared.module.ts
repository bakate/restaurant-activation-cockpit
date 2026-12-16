import { Global, Module } from "@nestjs/common";

import { CLOCK } from "#src/shared/application/ports/clock";
import { systemClock } from "./system-clock";
import { TelemetryShutdown } from "./telemetry/telemetry-shutdown";

@Global()
@Module({
  providers: [{ provide: CLOCK, useValue: systemClock }, TelemetryShutdown],
  exports: [CLOCK],
})
export class SharedModule {}
