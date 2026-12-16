// Past this age, the cockpit warns that the data may be out of date: a restaurant may already
// have fixed what a reason says. The nightly batch makes it about 12 hours old each morning.
export const staleAfterHours = 36;

export type DataFreshness = {
  // When the last successful sync committed.
  readonly syncedAt: Temporal.Instant;
  // The day the marts describe; null when they were empty.
  readonly asOfDay: string | null;
  readonly isStale: boolean;
};

export const describeDataFreshness = ({
  lastSync,
  now,
}: {
  readonly lastSync: {
    readonly syncedAt: Temporal.Instant;
    readonly asOfDay: string | null;
  };
  readonly now: Temporal.Instant;
}): DataFreshness => ({
  ...lastSync,
  isStale:
    Temporal.Instant.compare(
      now,
      lastSync.syncedAt.add({ hours: staleAfterHours }),
    ) > 0,
});
