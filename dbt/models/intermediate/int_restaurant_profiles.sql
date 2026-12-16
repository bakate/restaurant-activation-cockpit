-- What each restaurant's back-office profile holds on the as-of day: the latest photos, menu and
-- slots it recorded by then, and whether it gave its bank details. Photos, menu and slots are the
-- levers an account manager can ask for (ADR 0001), and reasons of the activation score (ADR
-- 0004); photos, menu and bank details are what a blocked restaurant misses. Every restaurant has
-- a row, with 0 or false for what it never recorded, so a consumer joins it without filling gaps.
with latest_events as (
    select distinct on (back_office_restaurant_id, event_type)
        back_office_restaurant_id,
        event_type,
        photo_count,
        dish_count,
        weekday_slot_count,
        weekend_slot_count
    from {{ ref('stg_back_office__events') }}
    where occurred_on <= {{ as_of_day() }}
        and event_type in (
            'photos-uploaded', 'menu-published', 'slots-opened', 'bank-details-added'
        )
    order by back_office_restaurant_id, event_type, occurred_at desc, event_id desc
),

profiles as (
    select
        back_office_restaurant_id,
        max(photo_count) as photo_count,
        max(dish_count) as dish_count,
        max(weekday_slot_count) as weekday_slot_count,
        max(weekend_slot_count) as weekend_slot_count,
        bool_or(event_type = 'bank-details-added') as has_bank_details
    from latest_events
    group by back_office_restaurant_id
)

select
    restaurants.restaurant_id,
    coalesce(profiles.photo_count, 0) as photo_count,
    coalesce(profiles.dish_count, 0) as dish_count,
    coalesce(profiles.weekday_slot_count, 0) as weekday_slot_count,
    coalesce(profiles.weekend_slot_count, 0) as weekend_slot_count,
    coalesce(profiles.has_bank_details, false) as has_bank_details
from {{ ref('int_restaurants') }} as restaurants
left join profiles on restaurants.restaurant_id = profiles.back_office_restaurant_id
