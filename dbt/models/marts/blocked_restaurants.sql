-- The restaurants the onboarding team must unblock on the as-of day: signed at least
-- blocked_after_days ago, not live, and not churned, since a cancelled contract has nothing left to
-- put live. One that goes live leaves the list at the next build. Each carries what its profile
-- still misses, the documents the onboarding team chases. The API orders them, oldest first.
{%- set blocked_after_days = var('blocked_after_days') %}

select
    restaurants.restaurant_id,
    restaurants.restaurant_name,
    restaurants.city,
    restaurants.signed_on,
    {{ as_of_day() }} - restaurants.signed_on as days_since_signature,
    profiles.dish_count = 0 as is_menu_missing,
    not profiles.has_bank_details as is_bank_details_missing,
    profiles.photo_count = 0 as is_photos_missing,
    {{ as_of_day() }} as as_of_day
from {{ ref('int_restaurants') }} as restaurants
inner join {{ ref('int_restaurant_profiles') }} as profiles
    on restaurants.restaurant_id = profiles.restaurant_id
where restaurants.signed_on <= {{ as_of_day() }} - {{ blocked_after_days }}
    and (restaurants.went_live_on is null or restaurants.went_live_on > {{ as_of_day() }})
    and not coalesce(restaurants.cancelled_on <= {{ as_of_day() }}, false)
