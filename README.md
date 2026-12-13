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

Milestone S1 in progress: a walking-skeleton API (health checks only) on Render, with a Neon database. Architecture, demo link and "what I deliberately didn't build" come with the next milestones.

## Run the API locally

```bash
pnpm install
docker compose up -d                     # PostgreSQL 18 with an `app` and an `app_test` database
cp apps/api/.env.example apps/api/.env
pnpm --filter api dev                    # http://localhost:3000/api/health
pnpm test && pnpm test:e2e               # e2e run against app_test, never against app
```

## Deploy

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
