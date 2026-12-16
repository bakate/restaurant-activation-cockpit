-- The reasons of the activation score of each live restaurant on the as-of day (ADR 0004): one row
-- per reason that applies, with a readable explanation, the numbers behind it as facts a draft
-- can quote, and the weight and action of the reason catalog. The "no follow-up yet" reason is
-- not here: the API adds it when the call list is read.
{%- set threshold = var('activation_seated_booking_threshold') %}
{%- set window_days = var('activation_window_days') %}

with restaurants as (
    select
        activations.restaurant_id,
        activations.days_since_live,
        activations.seated_booking_count,
        activations.late_no_show_count,
        activations.activation_state,
        activations.is_activation_provisional,
        activations.as_of_day,
        profiles.photo_count,
        profiles.dish_count,
        profiles.weekend_slot_count,
        least(activations.days_since_live, {{ window_days }}) as days_into_window,
        greatest({{ window_days }} - activations.days_since_live, 0) as days_left_in_window
    from {{ ref('restaurant_activation') }} as activations
    inner join {{ ref('int_restaurant_profiles') }} as profiles
        on activations.restaurant_id = profiles.restaurant_id
),

paces as (
    select
        *,
        -- The straight line from 0 seated bookings on the day it goes live to the threshold on
        -- the last day of the window.
        round({{ threshold }} * days_into_window / cast({{ window_days }} as numeric), 1)
            as expected_seated_booking_count,
        greatest({{ threshold }} - seated_booking_count, 0) as seated_bookings_needed
    from restaurants
),

reasons as (
    select
        restaurant_id,
        as_of_day,
        'booking_pace_below_trajectory' as reason,
        format(
            '%s seated bookings in %s days, %s expected on the way to %s by day %s',
            seated_booking_count,
            days_into_window,
            expected_seated_booking_count,
            {{ threshold }},
            {{ window_days }}
        ) as explanation,
        jsonb_build_object(
            'seated_booking_count', seated_booking_count,
            'expected_seated_booking_count', expected_seated_booking_count,
            'days_since_live', days_since_live,
            'days_left_in_window', days_left_in_window,
            'seated_bookings_needed', seated_bookings_needed,
            'activation_seated_booking_threshold', {{ threshold }},
            'activation_window_days', {{ window_days }}
        ) as facts
    from paces
    where seated_booking_count < expected_seated_booking_count

    union all

    -- Seated bookings and late no-shows reached the threshold: it was activated at an earlier
    -- build, until the no-shows were reported. Day 37 makes the loss final.
    select
        restaurant_id,
        as_of_day,
        'provisional_activation_lost',
        format(
            'Back to %s seated bookings, under %s, after late no-shows: %s',
            seated_booking_count,
            {{ threshold }},
            late_no_show_count
        ),
        jsonb_build_object(
            'seated_booking_count', seated_booking_count,
            'late_no_show_count', late_no_show_count,
            'activation_seated_booking_threshold', {{ threshold }}
        )
    from paces
    where activation_state = 'not_activated'
        and is_activation_provisional
        and seated_booking_count + late_no_show_count >= {{ threshold }}

    union all

    select
        restaurant_id,
        as_of_day,
        'no_weekend_slots_open',
        'No weekend slots open',
        jsonb_build_object('weekend_slot_count', weekend_slot_count)
    from paces
    where weekend_slot_count = 0

    union all

    select
        restaurant_id,
        as_of_day,
        'no_menu',
        'No menu published',
        jsonb_build_object('dish_count', dish_count)
    from paces
    where dish_count = 0

    union all

    select
        restaurant_id,
        as_of_day,
        'no_photos',
        'No photos on the profile',
        jsonb_build_object('photo_count', photo_count)
    from paces
    where photo_count = 0
)

select
    reasons.restaurant_id,
    reasons.reason,
    catalog.weight,
    reasons.explanation,
    catalog.action,
    reasons.facts,
    reasons.as_of_day
from reasons
-- A left join: a reason missing from the catalog fails the not_null tests instead of vanishing.
left join {{ ref('activation_score_reason_catalog') }} as catalog
    on reasons.reason = catalog.reason
