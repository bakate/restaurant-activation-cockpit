import { context, metrics, propagation, trace } from "@opentelemetry/api";
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  PeriodicExportingMetricReader,
} from "@opentelemetry/sdk-metrics";
import { InMemorySpanExporter } from "@opentelemetry/sdk-trace";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  startTelemetry,
  type Telemetry,
} from "#src/shared/infrastructure/telemetry/telemetry";
import { reportNightlyBatch } from "./nightly-batch-report";

const reportedAt = new Date("2027-03-02T20:09:00Z");

// What GitHub answers for the run's jobs: the report job itself is still running.
const jobsOfRun = (
  jobs: ReadonlyArray<{
    readonly name: string;
    readonly conclusion: string | null;
    readonly started_at: string;
    readonly completed_at: string | null;
  }>,
) => ({ total_count: jobs.length, jobs });

const succeededRun = jobsOfRun([
  {
    name: "simulate-day",
    conclusion: "success",
    started_at: "2027-03-02T20:00:00Z",
    completed_at: "2027-03-02T20:02:30Z",
  },
  {
    name: "build-analytics",
    conclusion: "success",
    started_at: "2027-03-02T20:02:40Z",
    completed_at: "2027-03-02T20:06:40Z",
  },
  {
    name: "sync-cockpit",
    conclusion: "success",
    started_at: "2027-03-02T20:06:50Z",
    completed_at: "2027-03-02T20:07:50Z",
  },
  {
    name: "report-telemetry",
    conclusion: null,
    started_at: "2027-03-02T20:08:00Z",
    completed_at: null,
  },
]);

const runWithFailedBuild = jobsOfRun([
  {
    name: "simulate-day",
    conclusion: "success",
    started_at: "2027-03-02T20:00:00Z",
    completed_at: "2027-03-02T20:02:30Z",
  },
  {
    name: "build-analytics",
    conclusion: "failure",
    started_at: "2027-03-02T20:02:40Z",
    completed_at: "2027-03-02T20:04:00Z",
  },
  {
    name: "sync-cockpit",
    conclusion: "skipped",
    started_at: "2027-03-02T20:04:05Z",
    completed_at: "2027-03-02T20:04:05Z",
  },
]);

let spanExporter: InMemorySpanExporter;
let metricExporter: InMemoryMetricExporter;
let telemetry: Telemetry;

beforeEach(() => {
  spanExporter = new InMemorySpanExporter();
  metricExporter = new InMemoryMetricExporter(
    AggregationTemporality.CUMULATIVE,
  );
  telemetry = startTelemetry({
    serviceName: "nightly-batch",
    environment: "test",
    traceExporter: spanExporter,
    metricReader: new PeriodicExportingMetricReader({
      exporter: metricExporter,
    }),
    instrument: "nothing",
  });
});

afterEach(async () => {
  await telemetry.shutdown();
  for (const api of [trace, metrics, context, propagation]) {
    api.disable();
  }
});

const report = async (jobs: unknown) => {
  const outcome = reportNightlyBatch({ day: "2027-03-02", jobs, reportedAt });
  await telemetry.flush();

  return outcome;
};

const sentSpans = () =>
  spanExporter.getFinishedSpans().map((span) => ({
    name: span.name,
    parent: spanExporter
      .getFinishedSpans()
      .find(
        (candidate) =>
          candidate.spanContext().spanId === span.parentSpanContext?.spanId,
      )?.name,
    durationSeconds:
      span.endTime[0] -
      span.startTime[0] +
      (span.endTime[1] - span.startTime[1]) / 1e9,
    status: span.status.code === 2 ? "error" : "ok",
    attributes: span.attributes,
  }));

// The last value of each gauge, as Grafana Cloud reads it.
const sentGauges = () =>
  (metricExporter.getMetrics().at(-1)?.scopeMetrics ?? []).flatMap(
    ({ metrics: sentMetrics }) =>
      sentMetrics.flatMap(({ descriptor, dataPoints }) =>
        dataPoints.map(({ attributes, value }) => ({
          name: descriptor.name,
          attributes,
          value,
        })),
      ),
  );

describe("Nightly batch report", () => {
  it("Given every step succeeded, when the run is reported, then each step sends its duration and outcome under the run's span, and the run is not failed", async () => {
    expect(await report(succeededRun)).toBe("success");

    expect(sentSpans()).toEqual(
      expect.arrayContaining([
        {
          name: "nightly batch",
          parent: undefined,
          durationSeconds: 470,
          status: "ok",
          attributes: {
            "nightly_batch.day": "2027-03-02",
            "nightly_batch.outcome": "success",
          },
        },
        {
          name: "build-analytics",
          parent: "nightly batch",
          durationSeconds: 240,
          status: "ok",
          attributes: {
            "nightly_batch.step": "build-analytics",
            "nightly_batch.outcome": "success",
          },
        },
      ]),
    );
    expect(sentSpans().map(({ name }) => name)).toEqual([
      "simulate-day",
      "build-analytics",
      "sync-cockpit",
      "nightly batch",
    ]);
    expect(sentGauges()).toEqual(
      expect.arrayContaining([
        {
          name: "nightly_batch.step.duration",
          attributes: {
            "nightly_batch.step": "simulate-day",
            "nightly_batch.outcome": "success",
          },
          value: 150,
        },
        {
          name: "nightly_batch.step.failed",
          attributes: { "nightly_batch.step": "sync-cockpit" },
          value: 0,
        },
        { name: "nightly_batch.run.failed", attributes: {}, value: 0 },
      ]),
    );
  });

  it("Given the analytics build failed, when the run is reported, then the build is in error, the sync is skipped without a duration, and the run is failed", async () => {
    expect(await report(runWithFailedBuild)).toBe("failure");

    expect(sentSpans()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "build-analytics",
          status: "error",
          attributes: {
            "nightly_batch.step": "build-analytics",
            "nightly_batch.outcome": "failure",
          },
        }),
        expect.objectContaining({
          name: "sync-cockpit",
          status: "error",
          attributes: {
            "nightly_batch.step": "sync-cockpit",
            "nightly_batch.outcome": "skipped",
          },
        }),
        expect.objectContaining({ name: "nightly batch", status: "error" }),
      ]),
    );
    expect(
      sentGauges().filter(
        ({ name, attributes }) =>
          name === "nightly_batch.step.duration" &&
          attributes["nightly_batch.step"] === "sync-cockpit",
      ),
    ).toEqual([]);
    expect(sentGauges()).toEqual(
      expect.arrayContaining([
        {
          name: "nightly_batch.step.failed",
          attributes: { "nightly_batch.step": "build-analytics" },
          value: 1,
        },
        { name: "nightly_batch.run.failed", attributes: {}, value: 1 },
      ]),
    );
  });

  it("Given the run was cancelled before the sync started, when the run is reported, then the sync is reported skipped and the run failed", async () => {
    const cancelledRun = jobsOfRun(
      runWithFailedBuild.jobs
        .filter(({ name }) => name !== "sync-cockpit")
        .map((job) =>
          job.name === "build-analytics"
            ? { ...job, conclusion: "cancelled" }
            : job,
        ),
    );

    expect(await report(cancelledRun)).toBe("failure");

    expect(sentSpans()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "build-analytics",
          attributes: expect.objectContaining({
            "nightly_batch.outcome": "cancelled",
          }),
        }),
        expect.objectContaining({
          name: "sync-cockpit",
          attributes: expect.objectContaining({
            "nightly_batch.outcome": "skipped",
          }),
        }),
      ]),
    );
  });
});
