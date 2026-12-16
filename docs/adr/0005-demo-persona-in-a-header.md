# The demo persona reaches the API in a header, unsigned

The public demo has no sign-in: a visitor picks a persona (an account manager, a team lead, the head of sales, the onboarding team) in one click, and the API still enforces that persona's role (spec, "Real authentication" out of scope). The cockpit sends the picked persona's id in an `x-demo-persona` header on every GraphQL request; the MCP server will send the same header. The API looks the id up in a fixed roster of personas, part of its code, and a guard checks the persona's role against the roles each query or mutation allows. An operation that states no role is refused, so a new resolver is closed until it says who may call it. A missing or unknown persona is `UNAUTHENTICATED`, a known one without the role is `FORBIDDEN`; the use cases then scope the rows to the persona (ADR 0002).

The header is not signed. Anyone may pick any persona: a signature would prove that a visitor chose the persona they send, which the demo grants anyway. What the demo shows is that the API, not the cockpit, decides what a persona can read. A cockpit that hid a tab would prove nothing; a request for another persona's data with a forged header still gets only that persona's own rows.

An account manager persona's id is the `account_manager_id` the CRM gives their restaurants, so a portfolio is the restaurants that carry it, without a mapping table.

## Considered options

- **A signed session cookie or JWT from a login mutation**: the shape of real authentication, but it adds a secret to manage and rotate on Render for no protection the demo needs, and the MCP server would need a token flow of its own.
- **The persona in a GraphQL argument** (`callList(persona: …)`): every query would carry it and every resolver would have to check it; a forgotten check would leak a portfolio.
- **The persona in the URL** (`/as/account-manager-01`): readable and shareable, but it lands in access logs and in the browser history, and still needs the same check on the API.

## Consequences

- Real authentication replaces one function, the one that turns a request into a persona, and the roster; the role guard, the allowed roles of each operation and the scoping of the use cases stay.
- The roster lives in the API, next to the data it scopes: it is synthetic like the data, and a persona that names no restaurant sees an empty list, not an error.
- Through the Netlify proxy, the browser sends the header on the same origin, so no CORS preflight is needed.
