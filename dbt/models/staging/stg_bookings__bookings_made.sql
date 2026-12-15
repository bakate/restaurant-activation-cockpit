-- The tables reserved by diners, one row per booking. No diner, no payment: the contract has none.
select
    payload ->> 'bookingId' as booking_id,
    payload ->> 'backOfficeRestaurantId' as back_office_restaurant_id,
    cast(payload ->> 'bookedFor' as date) as booked_for,
    cast(payload ->> 'partySize' as integer) as party_size,
    cast(payload ->> 'madeAt' as timestamptz) as made_at
from {{ source('raw', 'import_records') }}
where source = 'bookings' and payload ->> 'type' = 'booking-made'
