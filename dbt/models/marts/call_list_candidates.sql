-- The restaurants an account manager may have to call on the as-of day: live, at risk, not
-- churned, and still in their commitment, when they can still cancel at its end. An activated
-- restaurant is never one; a not-activated one stays one past day 30, until its commitment ends.
-- The API orders them by score, with the "no follow-up yet" reason added, then by the days left.
select
    activations.restaurant_id,
    activations.account_manager_id,
    activations.restaurant_name,
    {{ restaurant_area('activations.city', 'activations.postal_code') }} as area,
    activations.went_live_on,
    activations.days_since_live,
    activations.activation_state,
    activations.is_activation_provisional,
    scores.activation_score,
    scores.reason_count,
    activations.commitment_ends_on,
    activations.commitment_ends_on - activations.as_of_day as days_left_in_commitment,
    activations.as_of_day
from {{ ref('restaurant_activation') }} as activations
inner join {{ ref('activation_scores') }} as scores
    on activations.restaurant_id = scores.restaurant_id
where scores.is_at_risk
    and not activations.is_churned
    and activations.as_of_day < activations.commitment_ends_on
