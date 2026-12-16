# The activation score is a sum of weighted reasons, computed by dbt except for follow-ups

The **activation score** of a live restaurant is the sum of the weights of the reasons that apply to it. A reason either applies or not; it carries its weight, a readable explanation with the numbers behind it, and the action that fixes it. A higher score means a more urgent call. There is no hidden term: a score of 75 is 40 + 20 + 15, and the cockpit shows each of them.

| Reason                        | Applies when                                                                                           | Weight |
| :---------------------------- | :----------------------------------------------------------------------------------------------------- | -----: |
| Booking pace below trajectory | Fewer seated bookings than the straight line to 10 by day 30: `10 × min(days since live, 30) / 30`     |     40 |
| Provisional activation lost   | Not activated, still provisional, and seated bookings plus no-shows reported after their date reach 10 |     30 |
| No weekend slots open         | The latest slots opened have no weekend slot, or no slots were ever opened                             |     20 |
| No menu                       | No menu published                                                                                      |     15 |
| No photos                     | No photos uploaded                                                                                     |     15 |
| No follow-up yet (API)        | No follow-up recorded for the restaurant                                                               |     10 |

A live restaurant is **at risk** when it is not activated and either its score reaches the at-risk threshold, **40**, or its activation window is over. Past day 30 a not-activated restaurant can no longer be activated, whatever its score. With these weights, a pace below the trajectory alone makes a restaurant at risk; missing levers need all three of them, or one of them with a lost activation.

The **call list candidates** are the live restaurants that are at risk, not churned, and still in their commitment (3 months from the signature). An activated restaurant, even provisionally, is not a candidate; one that loses its provisional activation comes back with that reason. The API orders them by score, then by the days left in the commitment.

The weights, the at-risk threshold, the commitment and the minimum of similar restaurants are the `vars` of `dbt/dbt_project.yml`, next to the thresholds of ADR 0001. They change through a reviewed pull request, without a code change. Only dbt reads that file: the `activation_score_reason_catalog` mart publishes every reason once, with its weight, its action and who computes it, and a new reason starts with a row there.

## Follow-ups belong to the API

dbt computes every reason that depends on ingested data, as of the previous evening. The "no follow-up yet" reason depends on follow-ups the cockpit records itself: the API adds it when the call list is read, with the weight and action the reason catalog gives it, copied to the cockpit schema by the reverse ETL. The weight still comes from the settings file, but the API never parses a dbt file. A follow-up then changes the order at once, and the rule lives in one place. The score dbt computes ignores follow-ups, and so does the at-risk rule: a follow-up reorders the call list, it never takes a restaurant off it.

## Similar restaurants

The comparison an account manager shows a restaurant uses the activated restaurants of the same area whose activation is final: the median photos, weekend slots and seated bookings in the window. The area is the arrondissement in Paris, Lyon and Marseille, and the city elsewhere. Fewer than 5 similar restaurants give no median at all, only their count; no restaurant is ever named.

The spec groups them by area and cuisine. The sources carry no cuisine yet: adding it to the CRM signature changes every stored payload, so it lands with its own change of the ingestion contract and a new backfill. Cuisine then joins the key of the group, and the minimum of 5 still applies.

## Considered options

- **A 0-to-100 score with a fixed scale.** Rejected: rescaling hides which reason weighs what, the very defect of the CRM's abandoned health score.
- **Negative points for what goes well** (photos present, on pace). Rejected: a restaurant that does well is not called, so its points would explain nothing the account manager acts on.
- **The follow-up reason in dbt, from a sync of the follow-ups.** Rejected: a follow-up would change the list only the next morning.
- **The API reads its weight from `dbt_project.yml`.** Rejected: the API would depend on another tool's file layout, and a reason's code, weight and action would live in several places.
- **At risk from the score alone, past day 30 too.** Rejected: it would make a not-activated restaurant leave the list once its levers are fixed, while it is the most likely to churn when its commitment ends.

## Consequences

- Every reason a weight applies to is tested with dbt unit tests, as are the at-risk threshold, the candidate rule and the minimum of 5.
- Tuning a weight or the threshold changes the call list at the next build. Whether the list catches the restaurants that churn is read from the threshold validation's history, like the thresholds of ADR 0001.
