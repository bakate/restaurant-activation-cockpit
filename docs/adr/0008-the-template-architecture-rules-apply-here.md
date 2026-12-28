# The template's architecture rules apply here, checked by Biome

The layers and the module boundaries were a habit copied from [`turborepo-template`](https://github.com/bakate/turborepo-template), and nothing failed when a change broke them. The template now checks them with Biome, in `tooling/biome-config`. This project takes the same rules, unchanged, for `apps/api` and `apps/web`: a module or a feature does not import another one, and the inner layers do not know the outer ones. The rules' messages cite the template's own records (`docs/adr/` there), as "template ADR": its numbers are not this project's.

Applying them settled where three things live:

- **The persona is shared.** It is the identity of whoever calls (ADR 0005), and every module and feature reads it. The API's roster and guard are in `shared`, and the GraphQL module registers the guard: the graph is never served without it. `modules/personas` keeps the demo login's queries.
- **The cockpit schema's tables are shared.** The reverse ETL writes them and the activation module reads them: the tables are the contract between the two, and neither imports the other.
- **A command-line entry point sits at the root of its module**, as `<module>.module.ts` does: both choose the adapters, so neither belongs to `presentation`.

## Considered options

- **A port in the activation module for the persona and for the cockpit tables**, as the template does between two modules: it would copy the same types on each side, with one implementation and nothing to translate.
- **Turning off the rule against cross-module imports**: no file to move, but the next import between two domains would go unnoticed.

## Consequences

- A rule changes in the template first, then here.
- An exception is a `biome-ignore` with its reason, next to the code. Resolvers may take more than two constructor parameters, as controllers do: NestJS injects by position.
- The rules see direct static imports only.
