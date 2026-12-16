# The cockpit and the MCP server use GraphQL; ingestion stays REST

The API has two kinds of callers, and the line between them is who calls, not whether they read or write. The React cockpit and the MCP server compose views for people: a call list with its reasons, follow-ups and similar restaurants; a team view; a list of blocked restaurants; the facts of a draft. They use one GraphQL graph, for reads and for the few writes the cockpit makes (recording a follow-up, asking for a draft). The generator pushes idempotent batches machine to machine; it uses REST, where an idempotency key per record, a status code per batch and Problem Details for invalid records are simpler than in GraphQL. One graph for two clients means the authorization rules are written once: the MCP server calls the GraphQL API with the caller's persona instead of reading the database.

The schema is code-first with NestJS and Apollo Server on Express, like the Express API of `b2b-order-platform`. The SDL is generated and committed, so every pull request shows the contract change and `graphql-codegen` generates typed documents for the cockpit from it. The cockpit calls them with a small `fetch` and TanStack Query; one mutation invalidates the call list, so a normalized cache is not needed.

The schema follows the domain, not the tables of the application schema: `Restaurant`, `Reason`, `FollowUp`, `Cohort`, with one entry point per view (`callList`, `teamView`, `blockedRestaurants`). It has no generic filters and no pagination: a call list holds about 15 restaurants and a portfolio about 150. Asking for a draft is a mutation, `generateDraft`, although it stores nothing: each call spends LLM quota and returns a different text, and a query would be refetched by the client and replace the text the account manager is editing.

Expected failures of a mutation are union types in the schema, for example `FollowUpRecorded | RestaurantNotInPortfolio`, which carries ADR 0004 of `b2b-order-platform` (typed `Result` values) into GraphQL. GraphQL errors with an `extensions.code` are for authentication and bugs only.

Authorization lives in two places: a guard per resolver checks the role, and the use cases scope the rows to the persona (an account manager's portfolio, a team lead's team). No field differs by role today, so there are no field-level directives. How the persona reaches the API is a separate decision.

GraphQL costs what REST gives for free, and each cost has a counter:

- **N+1 queries**: a view's use case reads the reasons and follow-ups of all its restaurants at once, one `WHERE id = ANY($1)` each, and the domain composes them, so a field never loads per restaurant. Batching there, not in request-scoped DataLoaders under the resolvers, keeps the score, its reasons and the follow-up overlay in one module (ADR 0004).
- **Unbounded queries on a public demo**: a depth limit (about 6) and a complexity limit reject a query before it runs; introspection is off in production.
- **No HTTP cache**: every operation is a `POST`. It is accepted. The data changes once a night, 12 account managers use it, and the API reads tables the reverse ETL already computed. Persisted queries sent as `GET` behind a CDN are the answer if the load grows.

## Considered options

- **REST for everything**: one style and the HTTP cache, but one endpoint per view or an over-fetching resource per entity, and the MCP server would need its own aggregation and its own authorization.
- **GraphQL for reads, REST for every write**: the cockpit would need two clients for one follow-up mutation.
- **Schema-first**: useful when another team waits for the contract; here one developer owns both sides, and the TypeScript types would be written twice.
- **Mercurius on Fastify**: faster, but a different HTTP stack from the reference project, for a load of 12 users.
- **Apollo Client**: its normalized cache pays off with many overlapping mutations; the cockpit has one.
- **Federation**: it splits a graph between teams that own its parts. There is one service and one team; it is a topic for the scale-up to 11 countries.

## Consequences

- The ingestion module keeps the REST conventions of `b2b-order-platform`: Problem Details and e2e scenarios over HTTP. The read modules expose resolvers only.
- The web app gets `graphql-codegen` instead of the template's `openapi-codegen`, which stays deferred.
- The browser reaches `/api/graphql` through the Netlify proxy, on the same origin, so the API needs no CORS. The MCP server calls the Render service directly.
- Tests of the cockpit and the MCP server go through the GraphQL seam, per persona.
- A field that becomes sensitive for one role, such as an owner's contact, will need field-level authorization, and a growing load will need persisted queries and cursor pagination.
