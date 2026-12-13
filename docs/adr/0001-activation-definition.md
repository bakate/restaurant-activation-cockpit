# A restaurant is activated at 10 seated bookings within 30 days of going live

A restaurant is **activated** when it has at least 10 seated bookings within the 30 days after it goes live. A seated booking is neither cancelled nor a no-show. Both thresholds are settings, not constants in code.

The definition uses outcomes, not levers. Photos, a menu and open weekend slots are what an account manager can change, so they are the reasons of the activation score and the actions of a draft. If they were part of the definition, the score would explain a restaurant's state by the state itself.

The window starts when the restaurant goes live, not when it signs. About 15% of signed restaurants stay blocked before going live, and counting that delay would mix two problems with two owners: the onboarding team for blocked restaurants, the account manager for live ones.

The threshold of 10 comes from the experience of the best account manager, not from data. It must be checked on the historical cohorts before anyone relies on it: compare the 6-month churn of activated and not-activated restaurants. If the gap is small, the thresholds change, not the code.

No-shows are reported up to 7 days late. A restaurant's activation is therefore provisional until day 37, and the nightly computation recomputes the whole window instead of freezing a result on day 30.

## Considered options

- **Profile completeness** (photos, menu, slots). Rejected: it measures effort, not value, and becomes circular as soon as the score uses it.
- **Bookings counted from the signature date.** Rejected: it blames account managers for onboarding delays.
- **A learned model.** Rejected: there is no real history to train it on, and the CRM's previous 0-to-100 health score was abandoned because nobody could explain a value.

## Consequences

- The north star metric is the activation rate of each monthly cohort of restaurants going live, measured at day 37. The 6-month churn of new restaurants stays the business outcome, known 6 months later.
- The synthetic data must produce booking statuses that change after the booked date, and no payment data: the platform does not see payments.
