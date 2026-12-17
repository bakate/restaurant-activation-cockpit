# Restaurant activation cockpit

A quarter of newly signed restaurants cancel within 6 months, most of them when their 3-month commitment ends. Their account managers spend Monday morning across three tools guessing whom to call, and end up calling whoever complains loudest.

The cockpit tells each account manager **which live restaurants to call this week, why, and what to say**, and drafts the email. Every priority comes with readable reasons; the cockpit never sends anything.

| Metric                                                                | Target               |
| :-------------------------------------------------------------------- | :------------------- |
| Activation rate at day 37, per monthly cohort going live (north star) | Up, month over month |
| 6-month churn of new restaurants (business outcome)                   | 25% → 20%            |
| At-risk restaurants followed up within 7 days (usage)                 | Tracked from launch  |

"Activated" is defined in [ADR 0001](docs/adr/0001-activation-definition.md). The terms are in [GLOSSARY.md](GLOSSARY.md).

The data is synthetic and deterministic: "Tablée" is a fictional restaurant booking platform.

## Status

Milestone S1 in progress: the API, deployed on Render with a Neon database, ingests the CRM import, back-office events and bookings idempotently into the `raw` schema. A late no-show lands as a new record; one reported more than 7 days after the booked date is rejected. In production, `raw` holds 12 months of backfilled history, from 2025-12-15 to 2026-12-14, and the nightly batch adds each new day. After each nightly batch, dbt rebuilds the `analytics` schema: the activation state of each live restaurant, the activation rate of each monthly cohort, the threshold validation, and the CRM signatures quarantined because they match no back-office restaurant. Then the sync copies these marts into the `cockpit` schema the API reads.

Milestone S3 has started: an account manager picks their persona on the demo login and sees their call list, ordered by activation score then days left in the commitment, each restaurant with its reasons, the action that fixes each one and the comparison with similar restaurants, and the date of the data, with a banner past 36 hours. They record a follow-up (call or email, reached or not, a short note) and see each restaurant's past follow-ups, colleagues' included; the list opens on the restaurants with no follow-up in the last 7 days, each with an overdue badge. They ask for a draft email to a restaurant of their call list, edit it, and copy it or open it in their mail client: nothing is stored and nothing is sent. A team lead sees each account manager of their team, and the head of sales both teams: their at-risk restaurants, those followed up within 7 days and those overdue, with the same definition as the call list's badge, and opens an account manager's overdue restaurants. Beside it, the activation rate at day 37 of each monthly cohort, the current one marked provisional, and the threshold validation of each cohort: the 6-month churn of activated and not-activated restaurants, over all the teams. The onboarding team sees the blocked restaurants, signed but not live 14 days after their signature, the oldest first, each with its days since signature and what it misses: menu, bank details, photos. The cockpit (`apps/web`, React) reads the GraphQL API (ADR 0002). Architecture, demo link and "what I deliberately didn't build" come with the next milestones.

## Run the API locally

```bash
pnpm install
docker compose up -d                     # PostgreSQL 18 with an `app` and an `app_test` database
cp apps/api/.env.example apps/api/.env
pnpm --filter api db:migrate             # creates the raw schema
pnpm --filter api dev                    # http://localhost:3000/api/health
pnpm test && pnpm test:e2e               # e2e run against app_test, never against app
```

## Simulate a day

The simulation (`packages/simulation`) is a pure function of a seed and a day. The generator sends that day's signed restaurants and contract cancellations, then the back-office events and bookings of the restaurants signed before, in imports of at most 200 records per source. The history starts on 2025-12-15, the day the first restaurant signs (`firstSignatureDay`). About 15% of signed restaurants stay blocked: every live restaurant gave its bank details before going live, and about 70% of blocked restaurants never do. Within 6 months, about 10% of activated, 35% of not-activated and 50% of blocked restaurants cancel, most when their commitment ends, so ADR 0001's threshold can be checked against the history. About 2% of the records are sent twice or a day late, as real sources do, and ingestion absorbs them. Some CRM signatures cannot be matched to one back-office restaurant, so dbt quarantines them (ADR 0003): about 5% have no back-office ID, 1% name one the back-office never sends, 1% are CRM duplicates and 0.5% are re-signatures of churned restaurants. Each has its own idempotency key, so ingestion stores it. Sending the day again stores nothing new and reports every record as a duplicate, so a failed run is simply run again.

```bash
pnpm --filter generator simulate-day --seed 42 --day 2027-03-02 --dry-run     # print the records
pnpm --filter generator simulate-day --seed 42 --day 2027-03-02               # POST to http://localhost:3000/api
pnpm --filter generator simulate-day --seed 42 --day 2027-03-02 --api-url "$(cd terraform && terraform output -raw api_url)/api"
```

## Backfill and nightly batch

The backfill delivers a range of simulated days straight to the API's ingestion use case, in process, with a clock set to 22:00 in Paris on each day: the 7-day rule for late statuses applies as it would have on that day. 12 months take about 15 seconds against a local database. Then, each night at 20:00 UTC, the nightly batch simulates today in Paris and sends it to the API. Both use seed 42 and are safe to rerun.

```bash
pnpm --filter api backfill --seed 42 --to 2026-12-13   # from the first day of the history; DATABASE_URL from apps/api/.env
```

In production, both run from GitHub Actions in the `production` environment, which holds the `API_URL` variable (`terraform output -raw api_url`) and the `DATABASE_URL` secret:

- `backfill.yml`, run by hand, from the first day of the history to the day before the first nightly run. A day the nightly batch missed for more than a day is caught up here too: sent to the API days later, its late statuses would be rejected.
- `nightly-batch.yml`, every night. A failure opens a "Nightly batch failed" issue, or comments the open one, on top of GitHub's email. Its last job reports each step's duration and outcome to Grafana Cloud, which alerts on a failed run (see "Observe").

A rejected record fails either run. The generator never sends an invalid record, so a rejection is an idempotency key conflict: the stored history was made by another version of the generator. A change that only adds records, drawn after every earlier draw, such as the `bank-details-added` events, leaves the stored history as it was: running the backfill again sends the new records and reports the others as duplicates. **Any other change of the generator after a backfill means resetting `raw` and backfilling again:**

```bash
psql "$DATABASE_URL" -c "TRUNCATE raw.import_records, raw.import_batches"
```

## Build the analytics schema

The dbt project (`dbt/`) reads every record in `raw` and builds the `analytics` schema: staging views, intermediate tables, and the marts.

Identity is resolved first, in `int_signature_matches` (ADR 0003): a CRM signature matches the back-office restaurant with its exact back-office ID, if it is the first signature naming it. Every other signature is quarantined with its reason (missing back-office ID, unknown back-office ID, re-signature, CRM duplicate) and counts in no metric. Quarantined records stay in `raw`, and every build matches the whole history again: a signature that arrived before its restaurant's first back-office event matches at the next build.

- `quarantine_counts`: the quarantined records per source and reason, every reason listed even at zero.
- `restaurant_activation`: each live restaurant, activated or not activated (ADR 0001), provisional until day 37, and whether it has churned.
- `cohort_activation`: the activation rate of each monthly cohort going live, the north star. A churned restaurant stays in its cohort; the current cohort is provisional.
- `threshold_validation`: the 6-month churn of activated and not-activated restaurants per cohort, the check ADR 0001 asks for.
- `activation_score_reason_catalog`: every reason of the activation score once, with its weight, its action and who computes it (ADR 0004). The API reads the "no follow-up yet" reason from its copy in the cockpit schema.
- `activation_score_reasons` and `activation_scores`: the reasons of each live restaurant's activation score, each with its weight, its numbers and its action, and whether the restaurant is at risk. The "no follow-up yet" reason is added by the API.
- `call_list_candidates`: the live restaurants at risk, not churned and still in their commitment. A not-activated restaurant stays one past day 30, until its commitment ends.
- `blocked_restaurants`: the signed restaurants not live `blocked_after_days` (14) days after their signature and not churned, each with its days since signature and whether its menu, bank details and photos are missing.
- `similar_restaurants`: for each live restaurant, the medians of the activated restaurants of its area, or none under 5 of them.

The thresholds and the score's weights are the `vars` of `dbt/dbt_project.yml`, the settings file: changing one changes the marts at the next build, without a code change. `as_of_day` sets the day the marts describe (default: today in Paris).

```bash
cd dbt
uv sync                                               # dbt Core and its PostgreSQL adapter, from uv.lock
uv run dbt build                                      # models, then unit and data tests; reads PGHOST, PGDATABASE… (default: the docker compose database)
uv run dbt build --vars '{as_of_day: "2026-12-14"}'   # the marts as they were on that day
```

The nightly batch runs `dbt build` against production after sending the day; a failed model or test fails the batch. CI runs it on an empty `raw` schema: the unit tests bring their own fixtures.

## Sync the cockpit schema

The in-house reverse ETL copies nine marts from `analytics` into the `cockpit` schema, which the API reads and never `analytics`. Both schemas live in the same database, so the sync is SQL that runs inside PostgreSQL: it upserts every row of each mart, rewriting only the rows that differ, and deletes the rows a mart no longer holds, in one transaction. A reader sees the previous sync until it commits; a failed statement, such as a mart row that breaks a constraint of the cockpit tables, rolls the whole sync back. Running it again on the same marts changes nothing. The follow-ups the cockpit records live in the same schema, in `cockpit.follow_ups`, which no sync copies or deletes.

Each sync that changes the data records its time and the day the marts describe in `cockpit.syncs`; the last row is the date the cockpit will show.

```bash
pnpm --filter api db:migrate      # creates the cockpit schema
pnpm --filter api sync-cockpit    # after `uv run dbt build`; DATABASE_URL from apps/api/.env
psql "$DATABASE_URL" -c "SELECT synced_at, as_of_day FROM cockpit.syncs ORDER BY synced_at DESC LIMIT 1"
```

The nightly batch runs the sync after `dbt build`, and only when it succeeded: a failed model or test leaves the cockpit on the last successful sync. A failed sync opens or comments the same "Nightly batch failed" issue. CI runs the sync on the empty marts of its dbt job, so a mart column the cockpit tables no longer match fails the pull request.

## Run the cockpit locally

The cockpit is a React app that reads the GraphQL API at `/api/graphql`; Vite proxies it to the API in development. Its typed documents are generated from `apps/api/schema.gql`, the SDL the API writes from its resolvers when it starts outside production and commits.

```bash
pnpm --filter api dev                # the API, after a sync of the cockpit schema
pnpm --filter web dev                # http://localhost:5173: pick a persona
pnpm --filter web codegen            # after changing a query or the schema
```

There is no sign-in: a visitor picks a persona, and the cockpit sends its id in the `x-demo-persona` header (ADR 0005). The API enforces the persona's role on every query and mutation: only an account manager reads a call list, and only their own; only they record a follow-up, and only on a restaurant of their portfolio; only a team lead and the head of sales read the team view, and only for the teams they manage; only the onboarding team reads the blocked restaurants, and it records nothing. Introspection is off in production, and a query deeper than 6 levels or costing more than 100 fields is rejected before it runs.

```bash
curl -s localhost:3000/api/graphql -H 'content-type: application/json' -H 'x-demo-persona: account-manager-01' \
  -d '{"query":"{ dataFreshness { asOfDay isStale } callList { activationScore isFollowUpOverdue restaurant { id name } reasons { explanation action } } }"}'
```

The call list adds what depends on follow-ups when it is read (ADR 0004): the "no follow-up yet" reason, with the weight the reason catalog gives it from the settings file, and the overdue badge, for a restaurant with no follow-up, reached or not, in the last 7 days. A follow-up changes the list at once:

```bash
curl -s localhost:3000/api/graphql -H 'content-type: application/json' -H 'x-demo-persona: account-manager-01' \
  -d '{"query":"mutation($input: RecordFollowUpInput!) { recordFollowUp(input: $input) { __typename ... on FollowUp { followedUpAt } } }","variables":{"input":{"restaurantId":"<restaurant id>","type":"CALL","outcome":"NOT_REACHED","note":""}}}'
```

A restaurant outside the account manager's portfolio answers `RestaurantNotInPortfolio`, and nothing is recorded.

The team view reads the same follow-ups:

```bash
curl -s localhost:3000/api/graphql -H 'content-type: application/json' -H 'x-demo-persona: team-lead-01' \
  -d '{"query":"{ teams { teamLead { name } accountManagers { accountManager { id name } atRiskRestaurantCount followedUpWithin7DaysCount overdueRestaurantCount } } cohorts { cohortMonth activationRate isProvisional thresholdValidation { churnRateGap isFinal } } }"}'
```

`overdueRestaurants(accountManagerId: ...)` opens one account manager's overdue restaurants, in call order; an account manager outside the persona's teams answers `AccountManagerNotInTeam`.

The onboarding team reads the blocked restaurants, the longest since its signature first:

```bash
curl -s localhost:3000/api/graphql -H 'content-type: application/json' -H 'x-demo-persona: onboarding-team-01' \
  -d '{"query":"{ blockedRestaurants { name city signedOn daysSinceSignature missingItems } }"}'
```

## Draft an email

An account manager asks for a draft email to a restaurant of their call list (`emailDraft(restaurantId: ...)`, a query: nothing is stored). The API gathers the computed facts of the call list and hands them to the draft writer, its port to the AI: the restaurant's name, city, days live and seated bookings, its two weightiest reasons with their numbers and actions, the medians of similar restaurants, what is missing (no medians under 5 similar restaurants), the restaurant's language (`fr` in the MVP) and the account manager's name. Never diner data, owner contact details, follow-up notes, the score or the commitment. The draft says what is missing and proposes the actions of those reasons; the API refuses a draft that offers a discount or anything free, promises revenue or sells a paid option, and answers `DraftUnavailable`.

Production drafts with a deterministic writer, from the same facts: Mistral's API now requires pay-as-you-go billing, which the zero-cost constraint rules out. With `MISTRAL_API_KEY` set, Mistral writes the draft (`MISTRAL_MODEL`, default `mistral-small-latest`). The tests always use a stub in its place: CI never calls Mistral. The key would be the `mistral_api_key` Terraform variable (`TF_VAR_mistral_api_key` in `terraform/.env`), left empty in production.

```bash
curl -s localhost:3000/api/graphql -H 'content-type: application/json' -H 'x-demo-persona: account-manager-01' \
  -d '{"query":"query($id: ID!) { emailDraft(restaurantId: $id) { __typename ... on EmailDraft { subject body } } }","variables":{"id":"<restaurant id>"}}'
```

## Observe

The API and the nightly batch send OpenTelemetry traces and metrics to Grafana Cloud, on its free plan (ADR 0007). Each GraphQL request's span is named after its operation (`query CallList`), each ingestion request's after its route (`POST /api/ingestion/bookings`), with the database queries beneath; Render's health probes send nothing. Only the attributes of an allowlist leave the process: never a note, a persona, or the address or browser of a caller.

The nightly batch's last job reads the run's jobs from GitHub and sends one trace per run, a span per step with the times GitHub measured, and gauges of each step's duration and outcome. The "Nightly batch" dashboard shows the last run, each step's outcome and duration per night, and the runs as traces. Grafana emails an alert when the last run failed, and when no run has reported for 26 hours.

```bash
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 pnpm --filter api dev    # any OTLP receiver; unset, the API sends nothing
gh api repos/bakate/restaurant-activation-cockpit/actions/runs/<run id>/attempts/1/jobs \
  | pnpm --filter api report-nightly-batch --day 2027-03-02                 # reports a past run; needs the same variables
```

## Deploy

Terraform provisions the Neon project, the Render web service and the Grafana Cloud stack with its dashboard and alerts, on free plans only. The state lives in HCP Terraform, in the `restaurant-activation-cockpit` workspace of the `teranga_pulse` organization, set to local execution mode.

```bash
cd terraform
set -a; source .env; set +a   # NEON_API_KEY, RENDER_API_KEY, RENDER_OWNER_ID, GRAFANA_CLOUD_ACCESS_POLICY_TOKEN, TF_VAR_alert_email (terraform/.env is git-ignored)
terraform login       # once
terraform init
terraform apply       # then: curl "$(terraform output -raw api_health_url)"
terraform destroy     # removes everything
```

Grafana Cloud creates a stack at sign-up, and the free plan limits their number: Terraform adopts that one (`grafana_stack_slug` and `grafana_region` name it) rather than creating another. The Grafana Cloud token is an access policy of the organization (all stacks) with the `stacks`, `accesspolicies` and `stack-service-accounts` scopes. The dashboards and alerts are created through the stack's own API, with a service account token Terraform creates, so the first apply adopts the stack and creates that token first:

```bash
cat > import.tf <<'TF'   # once, never committed
import {
  to = grafana_cloud_stack.this
  id = var.grafana_stack_slug
}
TF
terraform apply -target=grafana_cloud_stack_service_account_token.terraform   # the stack must be updated in place, never replaced
rm import.tf
terraform apply
```

Grafana sends the alerts only to a member of its organization: `TF_VAR_alert_email` is the address of the Grafana account. The nightly batch sends its telemetry from the `production` environment on GitHub, which also holds the `OTEL_EXPORTER_OTLP_ENDPOINT` variable (`terraform output -raw otlp_endpoint`) and the `OTEL_EXPORTER_OTLP_HEADERS` secret (`terraform output -raw otlp_headers`); the API receives both through a Render environment group.

Netlify builds the cockpit from `netlify.toml` and proxies `/api/*` to the Render service, so the browser calls the API on the same origin. The Netlify site is linked to the repository once, in Netlify's UI, on the free plan.

Render rebuilds `apps/api/Dockerfile` on each push to `main`. It probes `/api/health/live`, which never touches the database, so Neon can suspend its compute; `/api/health` checks the database too.
