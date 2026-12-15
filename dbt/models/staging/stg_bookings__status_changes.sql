-- The cancellations and no-shows reported after a booking was made: each is a new record, never
-- an update of the booking, and can arrive up to 7 days after the booked date.
with status_changes as (
    select
        payload ->> 'bookingId' as booking_id,
        payload ->> 'status' as status,
        cast(payload ->> 'bookedFor' as date) as booked_for,
        cast(payload ->> 'reportedAt' as timestamptz) as reported_at
    from {{ source('raw', 'import_records') }}
    where source = 'bookings' and payload ->> 'type' = 'booking-status-changed'
)

select
    booking_id,
    status,
    booked_for,
    reported_at,
    {{ paris_date('reported_at') }} as reported_on
from status_changes
