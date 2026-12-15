-- The north star: the activation rate at day 37 of each monthly cohort of restaurants going live.
-- A churned restaurant stays in its cohort, or the rate would be biased upwards. A cohort is
-- provisional while one of its restaurants is: the current one always is.
select
    cohort_month,
    count(*) as live_restaurant_count,
    count(*) filter (where activation_state = 'activated') as activated_count,
    round(
        count(*) filter (where activation_state = 'activated') / cast(count(*) as numeric), 4
    ) as activation_rate,
    count(*) filter (where is_churned) as churned_count,
    bool_or(is_activation_provisional) as is_provisional,
    max(as_of_day) as as_of_day
from {{ ref('restaurant_activation') }}
group by cohort_month
