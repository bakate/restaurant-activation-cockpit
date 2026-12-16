-- The area similar restaurants are compared in (ADR 0004): the arrondissement in the cities that
-- have them, where it is the postal code, and the city elsewhere.
{% macro restaurant_area(city, postal_code) -%}
  case
    when {{ city }} in ('Paris', 'Lyon', 'Marseille') then {{ city }} || ' ' || {{ postal_code }}
    else {{ city }}
  end
{%- endmacro %}
