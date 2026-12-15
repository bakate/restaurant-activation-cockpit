-- The contracts signed in the CRM, one row per CRM account. The back-office ID can be missing:
-- matching it to a restaurant happens in int_restaurants.
select
    payload ->> 'crmAccountId' as crm_account_id,
    payload ->> 'backOfficeRestaurantId' as back_office_restaurant_id,
    payload ->> 'restaurantName' as restaurant_name,
    payload ->> 'city' as city,
    payload ->> 'postalCode' as postal_code,
    payload ->> 'accountManagerId' as account_manager_id,
    cast(payload ->> 'signedOn' as date) as signed_on,
    received_at
from {{ source('raw', 'import_records') }}
where source = 'crm' and payload ->> 'type' = 'contract-signed'
