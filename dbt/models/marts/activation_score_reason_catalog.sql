-- Every reason of the activation score (ADR 0004), once: its weight from the settings, the action
-- that fixes it, and who computes it. dbt computes the reasons that depend on ingested data; the
-- API computes "no follow-up yet" when the call list is read, and reads its weight and action
-- here, through the reverse ETL, never from the settings file. A new reason starts with a row.
{%- set weights = var('activation_score_weights') %}

select
    reason,
    weight,
    action,
    computed_by
from (
    values
        (
            'booking_pace_below_trajectory',
            {{ weights['booking_pace_below_trajectory'] }},
            'Find the seated bookings still needed: open weekend slots, complete the profile',
            'dbt'
        ),
        (
            'provisional_activation_lost',
            {{ weights['provisional_activation_lost'] }},
            'Ask how no-shows are handled: reminders, confirmations, a deposit policy',
            'dbt'
        ),
        (
            'no_weekend_slots_open',
            {{ weights['no_weekend_slots_open'] }},
            'Ask to open Friday evening and weekend slots',
            'dbt'
        ),
        (
            'no_menu',
            {{ weights['no_menu'] }},
            'Ask for the menu, with prices',
            'dbt'
        ),
        (
            'no_photos',
            {{ weights['no_photos'] }},
            'Ask for photos of the dining room and of a few dishes',
            'dbt'
        ),
        (
            'no_follow_up_yet',
            {{ weights['no_follow_up_yet'] }},
            'Call the restaurant: nobody has followed it up yet',
            'api'
        )
) as catalog (reason, weight, action, computed_by)
