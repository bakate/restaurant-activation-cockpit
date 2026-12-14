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

Milestone S1 in progress: the API ingests the CRM import, back-office events and bookings idempotently into the `raw` schema, locally for now. A late no-show lands as a new record; one reported more than 7 days after the booked date is rejected. A nightly batch and a 12-month backfill are ready; their first production runs wait for Terraform. The walking skeleton runs on Render with a Neon database; the ingestion deploy waits for Terraform (see Deploy). Architecture, demo link and "what I deliberately didn't build" come with the next milestones.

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

The simulation (`packages/simulation`) is a pure function of a seed and a day. The generator sends that day's signed restaurants and contract cancellations, then the back-office events and bookings of the restaurants signed before, in imports of at most 200 records per source. The history starts on 2025-12-15, the day the first restaurant signs (`firstSignatureDay`). About 15% of signed restaurants stay blocked. Within 6 months, about 10% of activated, 35% of not-activated and 50% of blocked restaurants cancel, most when their commitment ends, so ADR 0001's threshold can be checked against the history. About 2% of the records are sent twice or a day late, as real sources do, and ingestion absorbs them. Some CRM signatures cannot be matched to one back-office restaurant, so dbt quarantines them (ADR 0003): about 5% have no back-office ID, 1% name one the back-office never sends, 1% are CRM duplicates and 0.5% are re-signatures of churned restaurants. Each has its own idempotency key, so ingestion stores it. Sending the day again stores nothing new and reports every record as a duplicate, so a failed run is simply run again.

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
- `nightly-batch.yml`, every night. A failure opens a "Nightly batch failed" issue, or comments the open one, on top of GitHub's email.

A rejected record fails either run. The generator never sends an invalid record, so a rejection is an idempotency key conflict: the stored history was made by another version of the generator. **Changing the generator after a backfill means resetting `raw` and backfilling again:**

```bash
psql "$DATABASE_URL" -c "TRUNCATE raw.import_records, raw.import_batches"
```

## Deploy

> **Terraform is broken (since December 2026).** `terraform apply` has been failing for several days, so work runs locally until it is fixed. Pending once it works again: apply the new `packages/**` path in Render's build filter, deploy the ingestion module, and run one generator day against production (issue #2).

Terraform provisions the Neon project and the Render web service, on free plans only. The state lives in HCP Terraform, in the `restaurant-activation-cockpit` workspace of the `teranga_pulse` organization, set to local execution mode.

```bash
cd terraform
set -a; source .env; set +a   # NEON_API_KEY, RENDER_API_KEY, RENDER_OWNER_ID (terraform/.env is git-ignored)
terraform login       # once
terraform init
terraform apply       # then: curl "$(terraform output -raw api_health_url)"
terraform destroy     # removes both
```

Render rebuilds `apps/api/Dockerfile` on each push to `main`. It probes `/api/health/live`, which never touches the database, so Neon can suspend its compute; `/api/health` checks the database too.
