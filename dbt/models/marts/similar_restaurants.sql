-- For each live restaurant, what works nearby: the medians of the activated restaurants of its
-- area whose activation is final (ADR 0004). Fewer than the minimum give their count and no
-- median. Only medians leave this model, never a restaurant: an account manager must not quote a
-- competitor. Cuisine joins the area once the sources carry it.
with restaurants as (
    select
        activations.restaurant_id,
        {{ restaurant_area('activations.city', 'activations.postal_code') }} as area,
        activations.activation_state,
        activations.is_activation_provisional,
        activations.seated_booking_count,
        profiles.photo_count,
        profiles.weekend_slot_count,
        activations.as_of_day
    from {{ ref('restaurant_activation') }} as activations
    inner join {{ ref('int_restaurant_profiles') }} as profiles
        on activations.restaurant_id = profiles.restaurant_id
),

similar_groups as (
    select
        restaurants.restaurant_id,
        restaurants.area,
        restaurants.as_of_day,
        count(peers.restaurant_id) as similar_restaurant_count,
        percentile_cont(0.5) within group (order by peers.photo_count) as median_photo_count,
        percentile_cont(0.5) within group (
            order by peers.weekend_slot_count
        ) as median_weekend_slot_count,
        percentile_cont(0.5) within group (
            order by peers.seated_booking_count
        ) as median_seated_booking_count
    from restaurants
    left join restaurants as peers
        on restaurants.area = peers.area
        and restaurants.restaurant_id != peers.restaurant_id
        and peers.activation_state = 'activated'
        and not peers.is_activation_provisional
    group by restaurants.restaurant_id, restaurants.area, restaurants.as_of_day
)

{%- set has_enough = 'similar_restaurant_count >= ' ~ var('similar_restaurant_minimum_count') %}

select
    restaurant_id,
    area,
    similar_restaurant_count,
    {{ has_enough }} as has_enough_similar_restaurants,
    case when {{ has_enough }} then median_photo_count end as median_photo_count,
    case when {{ has_enough }} then median_weekend_slot_count end as median_weekend_slot_count,
    case when {{ has_enough }} then median_seated_booking_count end
        as median_seated_booking_count,
    as_of_day
from similar_groups
