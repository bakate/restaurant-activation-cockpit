# Restaurant activation

Account managers decide each week which newly signed restaurants to call, and what to tell them, so that more of them get real bookings before their commitment ends.

The cockpit speaks French by default and English on demand (ADR 0006). A term the cockpit shows has a fixed French label, as strict as the English term: "En ligne" and "Activé" are no more interchangeable than live and activated.

## People

**Account manager**:
The salesperson who owns a portfolio of restaurants once they are live, and calls them.
_French_: Account manager
_Avoid_: AM in code, sales rep, owner

**Team lead**:
A manager of account managers. Sees the whole team's portfolios and follow-ups, and is the only one who can grant a commercial discount.
_French_: Team lead

**Head of sales**:
The manager of the team leads. Sees both teams, like a team lead sees one.
_French_: Head of sales

**Team**:
A team lead and the account managers they manage. Each account manager is in one team; the demo has two teams of six.
_French_: Équipe

**Persona**:
A fictional person of Tablée a demo visitor picks instead of signing in. The API enforces the persona's role on every request (ADR 0005).
_French_: Persona
_Avoid_: user, login

**Onboarding team**:
The team that puts signed restaurants live in the back-office. It holds a restaurant until it goes live.
_French_: Équipe onboarding

## Restaurant lifecycle

A restaurant moves through **signed → live → activated**, or leaves at **churned**. Each step has one meaning; never use one word for another.

**Restaurant**:
One establishment, identified once across the CRM and the back-office. A group with several establishments is several restaurants.
_French_: Restaurant
_Avoid_: venue, account, client

**Signed**:
The restaurant has a contract in the CRM. Its commitment starts on the signature date.

**Live**:
The restaurant is visible and bookable on the platform. The day it goes live is day 0 of its activation window.
_French_: En ligne
_Avoid_: activated, onboarded, online

**Blocked**:
Signed but not live 14 days after the signature, and not churned, usually for a missing document (menu, bank details) or photos. The onboarding team reads the blocked restaurants and what each misses.
_French_: Bloqué

**Activated**:
Live, and at least 10 seated bookings within its activation window. The definition and its thresholds are in ADR 0001.
_French_: Activé
_Avoid_: successful, onboarded, "took off"

**Activation window**:
The first 30 days after a restaurant goes live.
_French_: Fenêtre d'activation

**Provisional activation**:
A restaurant's state, activated or not, before day 37 of its window: a no-show reported up to 7 days late can still change it. From day 37 it is final.
_French_: Activation provisoire

**Cohort**:
The restaurants that went live in the same calendar month. A churned restaurant stays in its cohort. A cohort is provisional while one of its restaurants has a provisional activation.
_Avoid_: batch, vintage

**Commitment**:
The first 3 months of a contract, after which the restaurant can cancel each month.
_French_: Engagement

**Churned**:
The restaurant cancelled its contract: it is churned from the day its contract cancellation takes effect.
_French_: Résilié
_Avoid_: lost, inactive

## Bookings

**Booking**:
A table reserved by a diner at a restaurant for a date.
_Avoid_: reservation

**Seated booking**:
A booking the diner honoured: neither cancelled nor a no-show. Its status can still change for 7 days after the booked date.
_French_: Réservation honorée
_Avoid_: real booking, honoured booking

**No-show**:
A booking the diner neither honoured nor cancelled. The restaurant reports it, sometimes days later.

## Follow-up

**At risk**:
A live restaurant that is not activated and is unlikely to be by the end of its window, according to the activation score, or whose window is over. ADR 0004 sets the threshold.
_French_: À risque

**Call list**:
The at-risk restaurants of an account manager's portfolio that are not churned and still in their commitment, ordered by activation score, then by the days left in the commitment.
_French_: Liste d'appels
_Avoid_: risk list, to-do list

**Activation score**:
A weighted set of rules over a restaurant's data. Every point it gives or takes comes with a readable reason.
_French_: Score d'activation
_Avoid_: health score, risk model

**Reason**:
One fact behind an activation score, such as "no photos" or "no weekend slots open", with its weight, the numbers behind it and the action that fixes it.
_French_: Raison

**Similar restaurants**:
The activated restaurants of a restaurant's area whose activation is final. Only their medians are shown, and none when fewer than 5 exist.
_French_: Restaurants comparables

**Follow-up**:
An account manager's contact with a restaurant (call or email), reached or not, recorded in the cockpit with a short note that holds no names or personal data. An unanswered call is still a follow-up.
_French_: Relance
_Avoid_: relance in code, touch, outreach

**Overdue**:
A restaurant of a call list with no follow-up, reached or not, in the last 7 days. The others are followed up within 7 days, the usage metric. A follow-up clears it; it never takes a restaurant off the call list.
_French_: Relance en retard
_Avoid_: late, neglected

**Draft**:
An email the AI writes from computed facts only. The account manager reviews, edits and sends it; the cockpit never sends.

## Ingestion

**CRM import**:
The contracts signed and cancelled in the CRM on one day, sent to the API by the generator in imports of at most 200 records.

**Contract cancellation**:
A CRM record saying that a restaurant's contract ends on a date. It names the CRM account, never the back-office restaurant: dbt finds the restaurant through that account's signature, whichever arrived first.
_Avoid_: churn event, termination

**Back-office event**:
A fact the back-office records about a restaurant at one instant: photos uploaded, menu published, slots opened, or going live. A later change is a new event.

**Booking status change**:
A cancellation or a no-show reported after a booking was made. It is a new record, never an update of the booking, and is rejected when ingestion receives it more than 7 days after the booked date.

**Import batch**:
One received import: its source, when it arrived and how many records it held. A replay is a new import batch whose records are all duplicates.
_Avoid_: load, job

**Nightly batch**:
The run that simulates today in Paris each night and sends it to the API, as the sources would at the end of their day.
_Avoid_: cron, sync

**Sync**:
One run of the in-house reverse ETL: it copies the marts into the cockpit schema the API reads, in one transaction, after a successful dbt build. The cockpit shows the date of the last successful sync.
_French_: Synchronisation
_Avoid_: export, refresh

**Backfill**:
The ingestion of a range of past simulated days, each received as the nightly batch would have received it on that day. It fills the history the cockpit's thresholds are checked against.
_Avoid_: seed, import (for the whole history)

**Idempotency key**:
The identifier a source gives each record. With the source, it identifies the record: the same key with the same payload is a duplicate and writes nothing; with another payload, the record is rejected and the stored one is kept.

## Identity

**Quarantine**:
The CRM signatures dbt cannot match to exactly one back-office restaurant, set aside with their reason every night until they match (ADR 0003). A quarantined signature counts in no metric. The data quality panel shows how many are quarantined per source and reason.
_French_: Quarantaine

**Missing back-office ID**:
A CRM signature that gives no back-office ID: nothing tells which back-office restaurant it is.
_French_: ID back-office manquant

**Unknown back-office ID**:
A CRM signature naming a back-office ID the back-office never sends, usually a typo. The restaurant exists in the back-office under its own ID.
_French_: ID back-office inconnu

**Re-signature**:
A new CRM account signed for a back-office restaurant whose earlier account was cancelled before it: a churned restaurant coming back. Its commitment must not inherit the earlier account's history.
_French_: Re-signature
_Avoid_: renewal, reactivation

**CRM duplicate**:
A second CRM account signed for a back-office restaurant whose earlier account is still under contract: the same deal entered twice, sometimes days later and with a different spelling. What tells it from a re-signature is only whether the earlier account was cancelled before the later signature.
_French_: Doublon CRM
_Avoid_: duplicate (alone: a duplicate is a record received twice under one idempotency key)
