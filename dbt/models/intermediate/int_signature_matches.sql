-- Every CRM signature, one row each, with its identity verdict: the only place that decides which
-- back-office restaurant a signature names (ADR 0003). Recomputed every night over all raw
-- records, so a signature that arrived before its restaurant's first back-office event matches
-- on the next build, and a corrected rule applies to the whole history.
--
-- A signature matches when its exact back-office ID is one the back-office sent, and it is the
-- first signature naming that restaurant: a later one never replaces it. There is no fuzzy
-- matching. Every other signature is quarantined with its reason and counts in no metric:
-- - missing_back_office_id: the CRM has no back-office ID;
-- - unknown_back_office_id: the back-office never sent this ID (a typo, or a restaurant whose
--   first event has not arrived yet);
-- - re_signature: a later signature, after the first account's contract was cancelled;
-- - crm_duplicate: a later signature while the first account is still under contract.
with back_office_restaurants as (
    select distinct back_office_restaurant_id
    from {{ ref('stg_back_office__events') }}
),

ranked_signatures as (
    select
        *,
        row_number() over (
            partition by back_office_restaurant_id
            order by signed_on, received_at, crm_account_id
        ) as signature_rank
    from {{ ref('stg_crm__contract_signatures') }}
),

-- The account a later signature is compared with: the first one, whose contract counts. Its
-- cancellation can arrive after the later signature; the next build then sees a re-signature.
first_signatures as (
    select
        signatures.back_office_restaurant_id,
        cancellations.cancelled_on
    from ranked_signatures as signatures
    left join {{ ref('stg_crm__contract_cancellations') }} as cancellations
        on signatures.crm_account_id = cancellations.crm_account_id
    where signatures.signature_rank = 1
),

reasoned_signatures as (
    select
        signatures.*,
        case
            when signatures.back_office_restaurant_id is null then 'missing_back_office_id'
            when back_office_restaurants.back_office_restaurant_id is null
                then 'unknown_back_office_id'
            when signatures.signature_rank = 1 then null
            when first_signatures.cancelled_on < signatures.signed_on then 're_signature'
            else 'crm_duplicate'
        end as quarantine_reason
    from ranked_signatures as signatures
    left join back_office_restaurants
        on signatures.back_office_restaurant_id = back_office_restaurants.back_office_restaurant_id
    left join first_signatures
        on signatures.back_office_restaurant_id = first_signatures.back_office_restaurant_id
)

select
    crm_account_id,
    back_office_restaurant_id,
    restaurant_name,
    city,
    postal_code,
    account_manager_id,
    signed_on,
    received_at,
    case when quarantine_reason is null then 'matched' else 'quarantined' end as identity_verdict,
    quarantine_reason
from reasoned_signatures
