-- One row per restaurant: a matched CRM signature (int_signature_matches), with what the
-- back-office and the CRM say about its lifecycle since.
with went_live as (
    select
        back_office_restaurant_id,
        min(occurred_on) as went_live_on
    from {{ ref('stg_back_office__events') }}
    where event_type = 'went-live'
    group by back_office_restaurant_id
)

select
    signatures.back_office_restaurant_id as restaurant_id,
    signatures.crm_account_id,
    signatures.restaurant_name,
    signatures.city,
    signatures.postal_code,
    signatures.account_manager_id,
    signatures.signed_on,
    went_live.went_live_on,
    cancellations.cancelled_on
from {{ ref('int_signature_matches') }} as signatures
left join went_live
    on signatures.back_office_restaurant_id = went_live.back_office_restaurant_id
left join {{ ref('stg_crm__contract_cancellations') }} as cancellations
    on signatures.crm_account_id = cancellations.crm_account_id
where signatures.identity_verdict = 'matched'
