# Telemetry sends an allowlist of attributes; the nightly batch reports its jobs as GitHub timed them

The API and the nightly batch send OpenTelemetry traces and metrics to Grafana Cloud's free plan, through its OTLP gateway. Nothing in them may identify a person: no diner data reaches the API at all, but an account manager's persona id, a follow-up's note, the address and browser of whoever calls the API are personal data, and the instrumentations record some of them by default. The HTTP instrumentation records `client.address` from `X-Forwarded-For`, which behind Render's proxy is the visitor's real address, and `user_agent.original`; the GraphQL instrumentation records the document, where a client may write a note inline.

So the exporter sends only the span attributes an allowlist names (`apps/api/src/shared/infrastructure/telemetry/allowed-attributes.ts`): the method, the route template and the status of a request; the type and name of a GraphQL operation; the database and the kind of a statement; the type of an exception; the day, step and outcome of the nightly batch. A span's status keeps its code and drops its message, and an exception event keeps its type and drops its message and stack: both may quote the value that failed. Whatever an instrumentation starts recording after an upgrade stays in the process until someone names it here.

The nightly batch runs three jobs on three runtimes (the generator, dbt and the sync). Rather than instrument each one, a last job runs whatever their outcome, reads the run's jobs from GitHub's API, and sends one span per job under one span per run, with the times GitHub measured, and three gauges: each step's duration, whether each step failed, and whether the run failed. A step that crashed, timed out or never started is reported as well as one that succeeded. A Grafana alert fires when the last run failed, and another when no run has reported for 26 hours.

## Considered options

- **A denylist of the attributes known to carry personal data**: shorter, but a new attribute or a new instrumentation leaks until someone notices. The allowlist fails closed: a missing attribute is a gap on a dashboard, not a leak.
- **The OpenTelemetry Collector's attribute processor**: the standard place to filter, but it is one more service to host; Render's free plan has one web service, and it runs the API.
- **Instrumenting each step of the nightly batch**: dbt would need its own OpenTelemetry setup in Python, and a step that fails before its code starts (a dependency install, a timeout) would report nothing.
- **A counter of failed runs**: each run is a new process whose counter starts at 1, so `increase()` reads a reset every night. A gauge of the last run's outcome is what the alert asks: did the last run fail?

## Consequences

- A useful attribute that is missing from Grafana needs a line in the allowlist, reviewed like any change that sends data out.
- Metrics are not filtered: the instrumentations' metrics carry fixed sets of attributes (method, route, status; database pool), none of them about a caller.
- The API sends nothing without `OTEL_EXPORTER_OTLP_ENDPOINT`: development, tests and CI send no telemetry.
- Grafana sees the nightly batch at the grain of a GitHub job; finer timings stay in the workflow's logs.
