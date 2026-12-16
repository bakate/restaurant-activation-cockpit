export const followUpTypes = ["call", "email"] as const;

export type FollowUpType = (typeof followUpTypes)[number];

export const followUpOutcomes = ["reached", "not_reached"] as const;

export type FollowUpOutcome = (typeof followUpOutcomes)[number];

// A short note, so the account manager remembers what was agreed. The cockpit warns not to put
// names or personal data in it.
export const followUpNoteMaxLength = 500;

// A follow-up the account manager records: when the cockpit receives it.
export type FollowUpToRecord = {
  readonly restaurantId: string;
  readonly accountManagerId: string;
  readonly type: FollowUpType;
  readonly outcome: FollowUpOutcome;
  readonly note: string;
  readonly followedUpAt: Temporal.Instant;
};

export type FollowUp = FollowUpToRecord & { readonly id: string };

// A restaurant of a call list is overdue once 7 days pass with no follow-up, reached or not: the
// definition of the usage metric, which the team view counts too.
export const followUpDueWithinDays = 7;

export const isFollowUpOverdue = ({
  followUps,
  now,
}: {
  readonly followUps: ReadonlyArray<FollowUp>;
  readonly now: Temporal.Instant;
}): boolean => {
  const dueSince = now.subtract({ hours: followUpDueWithinDays * 24 });

  return !followUps.some(
    ({ followedUpAt }) => Temporal.Instant.compare(followedUpAt, dueSince) > 0,
  );
};

// The latest first: the one a colleague made yesterday is the one to read before calling.
export const byLatestFirst = (left: FollowUp, right: FollowUp): number =>
  Temporal.Instant.compare(right.followedUpAt, left.followedUpAt) ||
  left.id.localeCompare(right.id);
