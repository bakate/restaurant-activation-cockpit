import type { Clock } from "#src/shared/application/ports/clock";

export const createTestClock = ({
  now,
}: {
  readonly now: Temporal.Instant;
}): Clock => ({
  now: () => now,
});
