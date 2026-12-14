import { platformTimeZone } from "@workspace/ingestion-contract/import-batch";
import {
  type DeliveredDay,
  deliverDay,
  type SendImport,
} from "@workspace/simulation/deliver-day";
import { simulateDays } from "@workspace/simulation/simulate-days";

import type { ImportBatchRepository } from "#src/modules/ingestion/application/ports/import-batch-repository.port";
import { IngestImportBatchUseCase } from "#src/modules/ingestion/application/use-cases/ingest-import-batch.use-case";
import { ingestionBySource } from "#src/modules/ingestion/presentation/source-ingestions";
import type { Clock } from "#src/shared/application/ports/clock";

// The nightly batch runs at 20:00 UTC: 21:00 or 22:00 in Paris. Each backfilled day is received
// at 22:00 in Paris, so the 7-day rule for late statuses applies as it would have on that day.
const receptionTime = Temporal.PlainTime.from("22:00");

const receivedAtOn = (day: string): Temporal.Instant =>
  Temporal.PlainDate.from(day)
    .toZonedDateTime({ timeZone: platformTimeZone, plainTime: receptionTime })
    .toInstant();

// Delivers the simulated days from `from` to `to`, one after another, to the ingestion use case
// and the given repository, in process: the same imports, verdicts and raw records as the nightly
// batch would have produced on each of those days. Running it again stores nothing new.
// `onDayBackfilled` sees each day as soon as it is delivered; throwing from it stops the backfill.
export const backfill = async ({
  importBatchRepository,
  seed,
  from,
  to,
  onDayBackfilled = () => {},
}: {
  readonly importBatchRepository: ImportBatchRepository;
  readonly seed: number;
  readonly from: string;
  readonly to: string;
  readonly onDayBackfilled?: (deliveredDay: DeliveredDay) => void;
}): Promise<ReadonlyArray<DeliveredDay>> => {
  let receivedAt = receivedAtOn(from);
  const clock: Clock = { now: () => receivedAt };
  const ingestImportBatchUseCase = new IngestImportBatchUseCase({
    importBatchRepository,
    clock,
  });
  // The in-process adapter: the routes' own parsing and verdicts, without HTTP.
  const sendImport: SendImport = ({ source, records }) =>
    ingestionBySource[source]({ ingestImportBatchUseCase, records });
  const deliveredDays: Array<DeliveredDay> = [];

  for (const simulatedDay of simulateDays({ seed, from, to })) {
    receivedAt = receivedAtOn(simulatedDay.day);

    const deliveredDay = await deliverDay({ simulatedDay, sendImport });
    deliveredDays.push(deliveredDay);
    onDayBackfilled(deliveredDay);
  }

  return deliveredDays;
};
