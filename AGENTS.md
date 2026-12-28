## Project Overview

`restaurant-activation-cockpit` is a portfolio project: an internal tool that tells account managers which newly live restaurants to call, why, and what to say. Start with `README.md` for the problem and the metrics.

It is a Turborepo monorepo with pnpm workspaces and catalogs (`pnpm-workspace.yaml`), bootstrapped from [`bakate/turborepo-template`](https://github.com/bakate/turborepo-template). Root configs and `tooling/` follow the template; change them there first, not here. `apps/api` is a NestJS API (health checks, the REST ingestion module and the GraphQL read API), deployed on Render with a Neon database; `terraform/` provisions both. `apps/web` is the React cockpit, deployed on Netlify (`netlify.toml`), whose GraphQL types are generated from `apps/api/schema.gql`. `packages/ui` re-exports Mantine and Tabler icons and holds the cockpit's theme: components name an intent (`color="urgent"`), never a hue. The cockpit speaks French by default and English on demand: every word it shows comes from the typed catalogs of `apps/web/src/shared/i18n` (ADR 0006), and a test fails on copy written in a component. `dbt/` is the dbt project that builds the `analytics` schema from `raw`; it is a uv project, not a pnpm workspace, and `uv run dbt build` tests it. The planned shape:

```text
deterministic generator (simulate-day)
→ idempotent REST ingestion (NestJS)
→ PostgreSQL (Neon): raw schema
→ dbt: staging → intermediate → marts (analytics schema)
→ in-house reverse ETL
→ GraphQL read API → React cockpit and a read-only MCP server
```

### Deferred from the template

These template parts land when a module needs them, not before:

- `tooling/openapi-codegen`: only if a web client calls a REST endpoint. The cockpit reads through GraphQL, so its client generator is `graphql-codegen` (ADR 0002).
- OpenAPI documentation: with the ingestion module.
- `CODING_STANDARDS.md`: its examples are the template's `todos` module; it is adapted to this domain with the first module.

The template's in-memory persistence is not planned: dbt reads what ingestion lands in PostgreSQL, so the API always needs its database, in development and in e2e tests too (`docker compose up -d`).

## Main Constraints

1. Zero cost: free plans only (Neon, Render, Netlify, Grafana Cloud, GitHub Actions, HCP Terraform).
2. Synthetic, deterministic data. Never real personal data.
3. Each milestone ends deployed and demonstrable.

## Domain

Use the terms of `GLOSSARY.md` in code, docs and commits. "Live" and "activated" are different states; never use one for the other. Respect the decisions in `docs/adr/` (index in `docs/adr/README.md`).

The AI only writes from computed facts: it never computes a score, never sends, never offers a discount, and never receives diner data.

## Working Rules

- Inspect before changing, explain the change briefly, work one step at a time.
- Provide a verification command after each step.
- Avoid unrelated refactors.
- Deliverables (code, docs, ADRs, commits) are in English.

## Code Style

Follow the conventions of the template and of `b2b-order-platform`, the reference project built from it.

- prefer `type` over `interface`
- prefer `Array<Type>` over `Type[]`
- prefer function expressions over function declarations
- prefer descriptive names; keep functions small and focused

Biome formats and lints the code; there is no Prettier or ESLint. Run `pnpm check` after a change; lint-staged runs Biome on staged files at commit, and the pre-push hook runs the type checks and the unit tests.

`pnpm check` also enforces the architecture of `apps/api` and `apps/web` (ADR 0008): the layers, the module boundaries, the `#src/*` imports, the scenario names. Each error says what to do instead. Fix the code rather than the rule; a `biome-ignore` needs a reason a reviewer would accept.

## Commits

Conventional commits. The scope is optional, and one of the list in `commitlint.config.js`. The pull request title becomes the commit on `main`, so CI lints it too.

## Tests

Tests describe behaviour, never construction: a reviewer reads each one as a scenario of the spec.

- Name each test `Given …, when …, then …`, in the glossary's terms.
- Test through a public interface: the GraphQL or REST API in e2e, a module's exported function, a component as a visitor sees it (`getByRole`, `getByText` in jsdom). Never assert a configuration value, an internal flag, a private classification or a log call.
- A test that breaks when the implementation changes and the behaviour does not is testing construction: rewrite it against what a caller observes.
- Prefer a real dependency (the test database, `fetch` stubbed at the network edge) to a mock of our own code.
- One exception, named as such: `no-hard-coded-copy.test.ts` is a guardrail on the source, not a behaviour; it keeps every visible word in the catalogs (ADR 0006).

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues on `bakate/restaurant-activation-cockpit`, through the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
