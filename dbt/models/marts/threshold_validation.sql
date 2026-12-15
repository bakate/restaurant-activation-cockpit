-- The check ADR 0001 asks for: per cohort, the churn of activated and not-activated restaurants
-- within 6 months of their signature. If the gap is small, the thresholds change, not the code.
-- A cohort is final once its activations are and the 6 months of each restaurant have passed.
with restaurants as (
    select
        *,
        coalesce(
            churned_on < signed_on + interval '{{ var("churn_window_months") }} months', false
        ) as churned_within_window,
        signed_on + interval '{{ var("churn_window_months") }} months' <= as_of_day
            as has_churn_window_passed
    from {{ ref('restaurant_activation') }}
),

groups as (
    select
        cohort_month,
        count(*) filter (where activation_state = 'activated') as activated_count,
        count(*) filter (
            where activation_state = 'activated' and churned_within_window
        ) as activated_churned_count,
        count(*) filter (where activation_state = 'not_activated') as not_activated_count,
        count(*) filter (
            where activation_state = 'not_activated' and churned_within_window
        ) as not_activated_churned_count,
        bool_and(not is_activation_provisional and has_churn_window_passed) as is_final,
        max(as_of_day) as as_of_day
    from restaurants
    group by cohort_month
),

rates as (
    select
        *,
        round(activated_churned_count / cast(nullif(activated_count, 0) as numeric), 4)
            as activated_churn_rate,
        round(
            not_activated_churned_count / cast(nullif(not_activated_count, 0) as numeric), 4
        ) as not_activated_churn_rate
    from groups
)

select
    cohort_month,
    activated_count,
    activated_churned_count,
    activated_churn_rate,
    not_activated_count,
    not_activated_churned_count,
    not_activated_churn_rate,
    not_activated_churn_rate - activated_churn_rate as churn_rate_gap,
    is_final,
    as_of_day
from rates
