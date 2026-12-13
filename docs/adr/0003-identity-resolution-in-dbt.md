# Ingestion only lands records; identity resolution and quarantine happen in dbt

The ingestion module stores what the generator sends, idempotently and append-only, and judges each record on its own: it is stored, a duplicate, or rejected. It never decides which restaurant a record belongs to. Matching a CRM record to a back-office restaurant, and quarantining what does not match exactly, is an intermediate dbt model recomputed every night.

Matching at ingestion depends on arrival order. A CRM record can name a back-office restaurant whose events have not arrived yet; at ingestion it would be quarantined for good, or need a reprocessing step, or force an order between sources. Four alternative interfaces for the ingestion module all stumbled on this case, which showed it was a placement problem, not an interface one. In dbt, every night sees all the raw records received so far, so a record that arrived early matches the next night without any reprocessing, and the four quarantine reasons live in one model: missing back-office ID, unknown back-office ID, re-signature, CRM duplicate. This is the split ELT intends: load untouched, transform in the warehouse.

The ingestion module keeps one use case behind three typed REST routes, one per source (CRM import, back-office events, bookings), each with its schema in a contract package shared with the generator. A record is identified by its source and idempotency key: the same key with the same payload is a duplicate and writes nothing; the same key with a different payload is rejected, never overwritten. A late booking status is a new event, and one reported more than 7 days after the booked date is rejected. Each batch is stored in one transaction. Persistence and the clock are the only seams, each with an in-memory and a real adapter.

## Considered options

- **Quarantine at ingestion, with a reprocessing endpoint**: heals early records, but adds an operation to run and a second place for identity rules.
- **Quarantine at ingestion, with a fixed order between sources**: the generator or a daily envelope sends the back-office first. It couples the module to the generator's schedule and breaks as soon as a source is late.
- **Quarantine from CRM facts only at ingestion, unknown IDs in dbt**: no ordering problem, but quarantine lives in two places with two counts.
- **A generic source registry**: makes a second CRM or another country a new file, for a need the MVP does not have.

## Consequences

- Quarantine counts are known the morning after, like every other figure in the cockpit (D-1). They reach the cockpit through the reverse ETL; the ingestion module exposes no count endpoint.
- The ingestion e2e scenarios cover idempotency, payload conflicts, rejection and late statuses; quarantine is tested with dbt tests on a seeded fixture.
- The `raw` schema holds every record received, including those that will be quarantined, so a corrected matching rule applies to the whole history at the next build.
- The generator is a pure function of a seed and a day, tested without the API.
