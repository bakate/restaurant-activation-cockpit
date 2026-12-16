# The cockpit writes its own words, from typed catalogs; the API sends facts

Tablée's account managers work in French, and an English cockpit is kept for the demo's visitors: the cockpit speaks French by default and English on demand, through a selector. Every word it shows comes from one catalog per locale. A catalog is a TypeScript module whose messages are functions of typed parameters (`seatedBookings: (count: number) => string`), and each locale's catalog `satisfies` the same `Messages` type, so a missing message or a wrong parameter fails the build. Plurals, dates and numbers go through `Intl`, with the locale of the catalog.

The API sends no sentence to the cockpit. A reason was a code with an English explanation and action written by dbt; it becomes a GraphQL type per reason, with the facts behind it as typed fields (`BookingPaceBelowTrajectoryReason { seatedBookingCount, expectedSeatedBookingCount, … }`), and the cockpit's catalog writes the explanation and the action. The facts are dbt's, unchanged: the cockpit puts numbers into words, it computes nothing. A reason the cockpit does not know yet arrives as a generic type with dbt's English text, so a new reason starts with a row in the reason catalog, as before (ADR 0004), and shows in English until a catalog names it.

## Considered options

- **i18next with JSON resources**: the common choice, with plural suffixes and tooling for translation platforms; its keys are checked by type augmentation but its parameters are loosely typed, and two locales written by the team need no platform.
- **dbt writes every locale** (`explanation_fr`, `explanation_en`): the marts would grow a column per locale and per text, and the wording of the cockpit would live in SQL, released with the nightly batch.
- **The API translates** from an `Accept-Language` header: the words would sit far from the components that show them, and the MCP server, which wants facts, would get sentences.

## Consequences

- A new locale is one catalog module: the compiler lists every message it lacks.
- dbt's English explanation and action stay in the marts as the reference text for the MCP server and the drafts; the cockpit no longer reads them for a known reason.
- The `_French_` label of each glossary term is the word the French catalog uses.
- The choice of locale stays in the browser (local storage); the API is language-neutral.
