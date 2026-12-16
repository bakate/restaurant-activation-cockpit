import type { Clock } from "#src/shared/application/ports/clock";

// Floored to the millisecond, as the Clock port requires.
export const systemClock: Clock = {
  now: () =>
    Temporal.Now.instant().round({
      smallestUnit: "millisecond",
      roundingMode: "floor",
    }),
};
