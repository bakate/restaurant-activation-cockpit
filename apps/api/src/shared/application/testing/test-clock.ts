import type { Clock } from "#src/shared/application/ports/clock";

export type TestClock = Clock & {
  // Moves the clock, so one test can send records days apart.
  readonly setNow: (now: Temporal.Instant) => void;
};

export const createTestClock = ({
  now,
}: {
  readonly now: Temporal.Instant;
}): TestClock => {
  let current = now;

  return {
    now: () => current,
    setNow: (next) => {
      current = next;
    },
  };
};
