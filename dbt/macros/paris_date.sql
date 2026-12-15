-- The platform runs in France: a day is a date in Paris, whatever the offset an instant was sent
-- with (packages/ingestion-contract, platformTimeZone).
{% macro paris_date(instant) -%}
  cast(({{ instant }}) at time zone 'Europe/Paris' as date)
{%- endmacro %}
