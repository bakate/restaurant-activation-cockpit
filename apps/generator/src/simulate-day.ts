import type { BackOfficeEventRecord } from "@workspace/ingestion-contract/back-office-event";
import type { BookingRecord } from "@workspace/ingestion-contract/booking";
import type { CrmSignatureRecord } from "@workspace/ingestion-contract/crm-import";

import { simulateRecordsSentOn } from "./simulate-lifecycle";
import { simulateSignatures } from "./simulate-signatures";

export type SimulatedDay = {
  readonly crmImport: {
    readonly records: ReadonlyArray<CrmSignatureRecord>;
  };
  readonly backOfficeEvents: {
    readonly records: ReadonlyArray<BackOfficeEventRecord>;
  };
  readonly bookings: {
    readonly records: ReadonlyArray<BookingRecord>;
  };
};

// A pure function of the seed and the day: no clock, no I/O (ADR 0003).
export const simulateDay = ({
  seed,
  day,
}: {
  readonly seed: number;
  readonly day: string;
}): SimulatedDay => {
  const { backOfficeEvents, bookings } = simulateRecordsSentOn({ seed, day });

  return {
    crmImport: { records: simulateSignatures({ seed, day }) },
    backOfficeEvents: { records: backOfficeEvents },
    bookings: { records: bookings },
  };
};
