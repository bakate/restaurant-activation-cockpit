# Architecture decisions

One short record per decision that is hard to reverse, surprising without context, and the result of a real trade-off. A new record takes the next number and a line below.

| #    | Decision                                                                                                                                                  |
| :--- | :-------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0001 | [A restaurant is activated at 10 seated bookings within 30 days of going live](0001-activation-definition.md)                                             |
| 0002 | [The cockpit and the MCP server use GraphQL; ingestion stays REST](0002-graphql-for-the-cockpit-rest-for-ingestion.md)                                    |
| 0003 | [Ingestion only lands records; identity resolution and quarantine happen in dbt](0003-identity-resolution-in-dbt.md)                                      |
| 0004 | [The activation score is a sum of weighted reasons, computed by dbt except for follow-ups](0004-activation-score-weights.md)                              |
| 0005 | [The demo persona reaches the API in a header, unsigned](0005-demo-persona-in-a-header.md)                                                                |
| 0006 | [The cockpit writes its own words, from typed catalogs; the API sends facts](0006-the-cockpit-writes-its-own-words.md)                                    |
| 0007 | [Telemetry sends an allowlist of attributes; the nightly batch reports its jobs as GitHub timed them](0007-telemetry-sends-an-allowlist-of-attributes.md) |
| 0008 | [The template's architecture rules apply here, checked by Biome](0008-the-template-architecture-rules-apply-here.md)                                      |
