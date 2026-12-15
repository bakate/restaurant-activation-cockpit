-- What the back-office records about a restaurant, one row per event. A later change is a new
-- event, never an update.
with events as (
    select
        payload ->> 'eventId' as event_id,
        payload ->> 'backOfficeRestaurantId' as back_office_restaurant_id,
        payload ->> 'type' as event_type,
        cast(payload ->> 'occurredAt' as timestamptz) as occurred_at,
        cast(payload ->> 'photoCount' as integer) as photo_count,
        cast(payload ->> 'dishCount' as integer) as dish_count,
        cast(payload ->> 'weekdaySlotCount' as integer) as weekday_slot_count,
        cast(payload ->> 'weekendSlotCount' as integer) as weekend_slot_count
    from {{ source('raw', 'import_records') }}
    where source = 'back-office'
)

select
    event_id,
    back_office_restaurant_id,
    event_type,
    occurred_at,
    {{ paris_date('occurred_at') }} as occurred_on,
    photo_count,
    dish_count,
    weekday_slot_count,
    weekend_slot_count
from events
