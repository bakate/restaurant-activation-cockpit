import { platformTimeZone } from "@workspace/ingestion-contract/import-batch";

// A booking's status can still change for 7 days after the booked date (GLOSSARY.md, ADR 0001).
// dbt keeps an activation provisional for as long, with its own copy of this number: change
// `booking_status_change_window_days` in dbt/dbt_project.yml with it.
export const bookingStatusChangeWindowDays = 7;

// Reported on the 7th day after the booked date, a status is on time; from the next midnight in
// Paris, it is too late. Judged on the instant ingestion receives it, from the injected clock.
export const isReportedTooLate = ({
  bookedFor,
  receivedAt,
}: {
  readonly bookedFor: Temporal.PlainDate;
  readonly receivedAt: Temporal.Instant;
}): boolean => {
  const firstInstantTooLate = bookedFor
    .add({ days: bookingStatusChangeWindowDays + 1 })
    .toZonedDateTime(platformTimeZone)
    .toInstant();

  return Temporal.Instant.compare(receivedAt, firstInstantTooLate) >= 0;
};
