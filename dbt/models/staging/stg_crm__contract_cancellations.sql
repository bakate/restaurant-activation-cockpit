-- The contracts cancelled in the CRM: each names its CRM account, never the restaurant.
select
    payload ->> 'crmAccountId' as crm_account_id,
    cast(payload ->> 'cancelledOn' as date) as cancelled_on,
    received_at
from {{ source('raw', 'import_records') }}
where source = 'crm' and payload ->> 'type' = 'contract-cancelled'
