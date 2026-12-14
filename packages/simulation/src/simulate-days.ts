import type { BackOfficeEventRecord } from "@workspace/ingestion-contract/back-office-event";
import type { BookingRecord } from "@workspace/ingestion-contract/booking";
import type { CrmRecord } from "@workspace/ingestion-contract/crm-import";

import {
  type DayNumber,
  type Delivery,
  lifecycleSpanDays,
  simulateLifecycle,
  toDay,
  toDayNumber,
} from "./simulate-lifecycle";
import { simulateSignatures } from "./simulate-signatures";

export { firstSignatureDay } from "./simulate-signatures";

// Indexed by source, as ingestion receives them: a source of the contract missing here fails to
// compile wherever the records are read by source (deliver-day.ts).
export type SimulatedRecords = {
  readonly crm: ReadonlyArray<CrmRecord>;
  readonly "back-office": ReadonlyArray<BackOfficeEventRecord>;
  readonly bookings: ReadonlyArray<BookingRecord>;
};

export type SimulatedDay = {
  readonly day: string;
  readonly records: SimulatedRecords;
};

const daysBetween = ({
  from,
  to,
}: {
  readonly from: DayNumber;
  readonly to: DayNumber;
}): ReadonlyArray<DayNumber> =>
  Array.from(
    { length: Math.max(to - from + 1, 0) },
    (_, index) => from + index,
  );

// What the sources send on each day from `from` to `to`, both included: that day's signatures,
// then the records of every restaurant signed before it, back-office events, bookings and contract
// cancellations. A pure function of the seed and the days: no clock, no I/O (ADR 0003). Each
// lifecycle is computed once for the whole range, so a year costs little more than a day.
export const simulateDays = ({
  seed,
  from,
  to,
}: {
  readonly seed: number;
  readonly from: string;
  readonly to: string;
}): ReadonlyArray<SimulatedDay> => {
  const firstDay = toDayNumber(from);
  const lastDay = toDayNumber(to);
  const signaturesByDay = new Map(
    daysBetween({ from: firstDay - lifecycleSpanDays, to: lastDay }).map(
      (signedOn) => [
        signedOn,
        simulateSignatures({ seed, day: toDay(signedOn) }),
      ],
    ),
  );
  const deliveriesBySentDay = Map.groupBy(
    [...signaturesByDay.values()]
      .flat()
      .flatMap((signature) => simulateLifecycle({ seed, signature }))
      .filter(({ sentOn }) => sentOn >= firstDay && sentOn <= lastDay),
    ({ sentOn }) => sentOn,
  );

  return daysBetween({ from: firstDay, to: lastDay }).map((sentOn) => {
    const deliveries: ReadonlyArray<Delivery> =
      deliveriesBySentDay.get(sentOn) ?? [];

    return {
      day: toDay(sentOn),
      records: {
        crm: [
          ...(signaturesByDay.get(sentOn) ?? []).map(({ record }) => record),
          ...deliveries.flatMap((delivery) =>
            delivery.source === "crm" ? [delivery.record()] : [],
          ),
        ],
        "back-office": deliveries.flatMap((delivery) =>
          delivery.source === "back-office" ? [delivery.record()] : [],
        ),
        bookings: deliveries.flatMap((delivery) =>
          delivery.source === "bookings" ? [delivery.record()] : [],
        ),
      },
    };
  });
};

// What the sources send on one day: the nightly batch simulates today, and nothing else.
export const simulateDay = ({
  seed,
  day,
}: {
  readonly seed: number;
  readonly day: string;
}): SimulatedDay => {
  const [simulatedDay] = simulateDays({ seed, from: day, to: day });

  if (simulatedDay === undefined) {
    throw new Error(`The day ${day} was not simulated.`);
  }

  return simulatedDay;
};
