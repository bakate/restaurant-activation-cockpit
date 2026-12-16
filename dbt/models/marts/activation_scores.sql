-- The activation score of each live restaurant on the as-of day: the sum of the weights of its
-- reasons (ADR 0004), and whether it is at risk. A not-activated restaurant is at risk from the
-- at-risk threshold, or once its window is over and it can no longer be activated. Follow-ups
-- play no part here: the API adds their reason to the score, never to the at-risk rule.
with scores as (
    select
        restaurant_id,
        sum(weight) as activation_score,
        count(*) as reason_count
    from {{ ref('activation_score_reasons') }}
    group by restaurant_id
)

select
    activations.restaurant_id,
    coalesce(scores.activation_score, 0) as activation_score,
    coalesce(scores.reason_count, 0) as reason_count,
    activations.activation_state = 'not_activated'
    and (
        coalesce(scores.activation_score, 0) >= {{ var('at_risk_score_threshold') }}
        or activations.days_since_live >= {{ var('activation_window_days') }}
    ) as is_at_risk,
    activations.as_of_day
from {{ ref('restaurant_activation') }} as activations
left join scores on activations.restaurant_id = scores.restaurant_id
