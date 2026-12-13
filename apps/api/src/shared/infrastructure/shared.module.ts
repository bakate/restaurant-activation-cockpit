import { Global, Module } from "@nestjs/common";

import { CLOCK, type Clock } from "#src/shared/application/ports/clock";

// Floored to the millisecond, as the Clock port requires.
const systemClock: Clock = {
  now: () =>
    Temporal.Now.instant().round({
      smallestUnit: "millisecond",
      roundingMode: "floor",
    }),
};

@Global()
@Module({
  providers: [{ provide: CLOCK, useValue: systemClock }],
  exports: [CLOCK],
})
export class SharedModule {}
