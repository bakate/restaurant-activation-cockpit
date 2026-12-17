import { text } from "node:stream/consumers";
import { parseArgs } from "node:util";
import { z } from "zod";
import { reportNightlyBatch } from "#src/modules/nightly-batch/nightly-batch-report";
import { startTelemetryFromEnvironment } from "#src/shared/infrastructure/telemetry/telemetry";

// Runs last in the nightly batch, whatever its steps' outcome. It reads the run's jobs as GitHub
// reports them, on stdin, and sends their durations and outcomes to Grafana Cloud. It never fails
// the run for the batch: the batch's own jobs already did.
const usage =
  "Usage: gh api repos/{owner}/{repo}/actions/runs/{run_id}/attempts/{attempt}/jobs | pnpm --filter api report-nightly-batch --day <YYYY-MM-DD>";

const optionsSchema = z.object({ day: z.iso.date() });

const run = async (): Promise<void> => {
  const { values } = parseArgs({ options: { day: { type: "string" } } });
  const options = optionsSchema.safeParse(values);

  if (!options.success) {
    throw new Error(`${z.prettifyError(options.error)}\n${usage}`);
  }

  const telemetry = startTelemetryFromEnvironment({
    serviceName: "nightly-batch",
    instrument: "nothing",
  });

  try {
    const outcome = reportNightlyBatch({
      day: options.data.day,
      jobs: JSON.parse(await text(process.stdin)),
      reportedAt: new Date(),
    });

    process.stdout.write(
      `Reported the nightly batch of ${options.data.day}: ${outcome}.\n`,
    );
  } finally {
    // Sends the spans and the gauges before the process exits.
    await telemetry.shutdown();
  }
};

void run().catch((error: unknown) => {
  process.stderr.write(
    `The nightly batch report failed: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
