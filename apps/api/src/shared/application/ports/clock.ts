export type Clock = {
  // At millisecond precision at most: PostgreSQL keeps microseconds and the API answers
  // milliseconds, so an instant must read the same in a response and in the database.
  readonly now: () => Temporal.Instant;
};

export const CLOCK = Symbol("CLOCK");
