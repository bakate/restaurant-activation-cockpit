-- The activation state of each live restaurant on the as-of day (ADR 0001): activated at the
-- threshold of seated bookings within the window that starts the day it goes live, not the day it
-- signs. The whole window is recomputed at every build, so a no-show reported late can make an
-- activated restaurant not activated again; the state is provisional until no status in the window
-- can change any more (day 37). A churned restaurant keeps its row: it stays in its cohort.
{%- set window_days = var('activation_window_days') %}

with live_restaurants as (
    select *
    from {{ ref('int_restaurants') }}
    where went_live_on <= {{ as_of_day() }}
),

bookings_in_window as (
    select
        restaurants.restaurant_id,
        count(*) filter (where bookings.status = 'seated') as seated_booking_count,
        -- No-shows reported after their booked date: seated bookings at the builds in between, the
        -- ones that can take a provisional activation away.
        count(*) filter (
            where bookings.status = 'no_show'
            and bookings.no_show_reported_on > bookings.booked_for
        ) as late_no_show_count
    from live_restaurants as restaurants
    inner join {{ ref('int_bookings') }} as bookings
        on restaurants.restaurant_id = bookings.restaurant_id
        and bookings.booked_for >= restaurants.went_live_on
        and bookings.booked_for < restaurants.went_live_on + {{ window_days }}
    group by restaurants.restaurant_id
),

activations as (
    select
        restaurants.*,
        coalesce(bookings.seated_booking_count, 0) as seated_booking_count,
        coalesce(bookings.late_no_show_count, 0) as late_no_show_count
    from live_restaurants as restaurants
    left join bookings_in_window as bookings
        on restaurants.restaurant_id = bookings.restaurant_id
)

select
    restaurant_id,
    crm_account_id,
    account_manager_id,
    restaurant_name,
    city,
    postal_code,
    signed_on,
    went_live_on,
    cast(date_trunc('month', went_live_on) as date) as cohort_month,
    {{ as_of_day() }} - went_live_on as days_since_live,
    seated_booking_count,
    late_no_show_count,
    case
        when seated_booking_count >= {{ var('activation_seated_booking_threshold') }}
            then 'activated'
        else 'not_activated'
    end as activation_state,
    {{ as_of_day() }} < went_live_on + {{ window_days + var('booking_status_change_window_days') }}
        as is_activation_provisional,
    -- The first months of the contract, after which the restaurant can cancel each month.
    cast(signed_on + interval '{{ var("commitment_months") }} months' as date)
        as commitment_ends_on,
    case when cancelled_on <= {{ as_of_day() }} then cancelled_on end as churned_on,
    coalesce(cancelled_on <= {{ as_of_day() }}, false) as is_churned,
    {{ as_of_day() }} as as_of_day
from activations
