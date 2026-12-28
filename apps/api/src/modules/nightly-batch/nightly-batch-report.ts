import {
  metrics,
  ROOT_CONTEXT,
  SpanStatusCode,
  trace,
} from "@opentelemetry/api";
import { z } from "zod";

// The jobs of .github/workflows/nightly-batch.yml, in the order they run.
const nightlyBatchSteps = [
  "simulate-day",
  "build-analytics",
  "sync-cockpit",
] as const;

type NightlyBatchStep = (typeof nightlyBatchSteps)[number];

type StepOutcome = "success" | "failure" | "cancelled" | "skipped";

// A job's conclusion, as GitHub reports it.
const conclusions = [
  "success",
  "failure",
  "timed_out",
  "startup_failure",
  "action_required",
  "stale",
  "neutral",
  "cancelled",
  "skipped",
] as const;

type Conclusion = (typeof conclusions)[number];

// A step after a failed one is skipped.
const stepOutcomeByConclusion = {
  success: "success",
  failure: "failure",
  timed_out: "failure",
  startup_failure: "failure",
  action_required: "failure",
  stale: "failure",
  neutral: "success",
  cancelled: "cancelled",
  skipped: "skipped",
} as const satisfies Record<Conclusion, StepOutcome>;

// What GitHub answers on GET /repos/{owner}/{repo}/actions/runs/{run_id}/attempts/{attempt}/jobs:
// the fields the report reads.
const workflowJobsSchema = z.object({
  jobs: z.array(
    z.object({
      name: z.string(),
      conclusion: z.enum(conclusions).nullable(),
      started_at: z.iso.datetime({ offset: true }),
      completed_at: z.iso.datetime({ offset: true }).nullable(),
    }),
  ),
});

type StepRun = {
  readonly step: NightlyBatchStep;
  readonly outcome: StepOutcome;
  readonly startedAt: Date;
  readonly completedAt: Date;
};

const isNightlyBatchStep = (name: string): name is NightlyBatchStep =>
  nightlyBatchSteps.some((step) => step === name);

// Reads the run's jobs from GitHub's answer. A step GitHub does not list never ran: the run was
// cancelled before it.
const parseStepRuns = (
  response: unknown,
  reportedAt: Date,
): ReadonlyArray<StepRun> => {
  const jobByName = new Map(
    workflowJobsSchema
      .parse(response)
      .jobs.filter(({ name }) => isNightlyBatchStep(name))
      .map((job) => [job.name, job]),
  );

  return nightlyBatchSteps.map((step) => {
    const job = jobByName.get(step);

    if (job === undefined) {
      return {
        step,
        outcome: "skipped",
        startedAt: reportedAt,
        completedAt: reportedAt,
      };
    }

    return {
      step,
      // A job still running when the report starts has not succeeded.
      outcome:
        job.conclusion === null
          ? "failure"
          : stepOutcomeByConclusion[job.conclusion],
      startedAt: new Date(job.started_at),
      completedAt: new Date(job.completed_at ?? reportedAt),
    };
  });
};

const millisecondsPerSecond = 1_000;

// The run fails as soon as one step did not succeed: a skipped step follows a failed one.
const runOutcomeOf = (
  stepRuns: ReadonlyArray<StepRun>,
): "success" | "failure" =>
  stepRuns.every(({ outcome }) => outcome === "success")
    ? "success"
    : "failure";

// Reports a nightly run from its jobs, as GitHub answers on
// GET /repos/{owner}/{repo}/actions/runs/{run_id}/attempts/{attempt}/jobs: one span per run, one
// child span per step with its real start and end, and the gauges the dashboard and the alert read.
// Gauges, not counters: each run is a new process, so a counter would start again at 1 every night.
// Throws when the answer is not GitHub's jobs.
export const reportNightlyBatch = ({
  day,
  jobs,
  reportedAt,
}: {
  readonly day: string;
  readonly jobs: unknown;
  // When the report runs: a job still running then has not succeeded.
  readonly reportedAt: Date;
}): "success" | "failure" => {
  const stepRuns = parseStepRuns(jobs, reportedAt);
  const tracer = trace.getTracer("nightly-batch");
  const meter = metrics.getMeter("nightly-batch");
  const stepDuration = meter.createGauge("nightly_batch.step.duration", {
    description: "How long the step of the last nightly run took.",
    unit: "s",
  });
  const stepFailed = meter.createGauge("nightly_batch.step.failed", {
    description: "1 when the step of the last nightly run did not succeed.",
  });
  const runFailed = meter.createGauge("nightly_batch.run.failed", {
    description: "1 when the last nightly run failed.",
  });

  const runOutcome = runOutcomeOf(stepRuns);
  const startedAt = new Date(
    Math.min(...stepRuns.map(({ startedAt }) => startedAt.getTime())),
  );
  const completedAt = new Date(
    Math.max(...stepRuns.map(({ completedAt }) => completedAt.getTime())),
  );

  const runSpan = tracer.startSpan("nightly batch", {
    startTime: startedAt,
    attributes: {
      "nightly_batch.day": day,
      "nightly_batch.outcome": runOutcome,
    },
  });
  const runContext = trace.setSpan(ROOT_CONTEXT, runSpan);

  for (const { step, outcome, startedAt, completedAt } of stepRuns) {
    const stepSpan = tracer.startSpan(
      step,
      {
        startTime: startedAt,
        attributes: {
          "nightly_batch.step": step,
          "nightly_batch.outcome": outcome,
        },
      },
      runContext,
    );

    if (outcome !== "success") {
      stepSpan.setStatus({ code: SpanStatusCode.ERROR });
    }

    stepSpan.end(completedAt);

    // A skipped step never ran: it has no duration.
    if (outcome !== "skipped") {
      stepDuration.record(
        (completedAt.getTime() - startedAt.getTime()) / millisecondsPerSecond,
        { "nightly_batch.step": step, "nightly_batch.outcome": outcome },
      );
    }

    stepFailed.record(outcome === "success" ? 0 : 1, {
      "nightly_batch.step": step,
    });
  }

  if (runOutcome === "failure") {
    runSpan.setStatus({ code: SpanStatusCode.ERROR });
  }

  runSpan.end(completedAt);
  runFailed.record(runOutcome === "failure" ? 1 : 0);

  return runOutcome;
};
