-- The day the marts describe, as a date in Paris: the `as_of_day` setting, or today. Every
-- window and "is it churned yet" is measured from it, so a replay of the history is reproducible.
{% macro as_of_day() -%}
  {%- if var('as_of_day', none) -%}
    cast('{{ var("as_of_day") }}' as date)
  {%- else -%}
    {{ paris_date('current_timestamp') }}
  {%- endif -%}
{%- endmacro %}
