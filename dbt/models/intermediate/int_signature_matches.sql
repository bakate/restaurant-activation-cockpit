-- Every CRM signature, one row each, with its identity verdict: the only place that decides which
-- back-office restaurant a signature names (ADR 0003). Recomputed every night over all raw
-- records, so a signature that arrived before its restaurant's first back-office event matches
-- on the next build.
--
-- A signature matches when its exact back-office ID is one the back-office sent, and it is the
-- first signature naming that restaurant: a later one (a CRM duplicate or a re-signature) never
-- replaces it. Every other signature is unmatched and counts in no metric; naming the reason of
-- each, for quarantine, refines `identity_verdict` here and nowhere else.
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
)

select
    signatures.crm_account_id,
    signatures.back_office_restaurant_id,
    signatures.restaurant_name,
    signatures.city,
    signatures.postal_code,
    signatures.account_manager_id,
    signatures.signed_on,
    case
        when back_office_restaurants.back_office_restaurant_id is not null
            and signatures.signature_rank = 1
            then 'matched'
        else 'unmatched'
    end as identity_verdict
from ranked_signatures as signatures
left join back_office_restaurants
    on signatures.back_office_restaurant_id = back_office_restaurants.back_office_restaurant_id
