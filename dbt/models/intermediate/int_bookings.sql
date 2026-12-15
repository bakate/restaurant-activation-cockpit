-- Each booking made by the as-of day, with its status on that day. A booking is seated once its
-- date has passed, unless a cancellation or a no-show was reported by then: a no-show reported
-- tomorrow turns today's seated booking into a no-show at the next build.
with status_changes as (
    select
        booking_id,
        bool_or(status = 'cancelled') as is_cancelled,
        bool_or(status = 'no-show') as is_no_show
    from {{ ref('stg_bookings__status_changes') }}
    where reported_on <= {{ as_of_day() }}
    group by booking_id
)

select
    bookings.booking_id,
    bookings.back_office_restaurant_id as restaurant_id,
    bookings.booked_for,
    bookings.party_size,
    case
        when status_changes.is_cancelled then 'cancelled'
        when status_changes.is_no_show then 'no_show'
        when bookings.booked_for <= {{ as_of_day() }} then 'seated'
        else 'upcoming'
    end as status
from {{ ref('stg_bookings__bookings_made') }} as bookings
left join status_changes on bookings.booking_id = status_changes.booking_id
where {{ paris_date('bookings.made_at') }} <= {{ as_of_day() }}
