-- The records in quarantine, counted per source and reason, every reason of the quarantine_reasons
-- seed listed even at zero: how much of what the sources send counts in no metric, and why
-- (ADR 0003). Identity is resolved for CRM signatures only, so the CRM is the only source.
with quarantined_signatures as (
    select
        'crm' as source,
        quarantine_reason,
        count(*) as quarantined_record_count
    from {{ ref('int_signature_matches') }}
    where identity_verdict = 'quarantined'
    group by quarantine_reason
)

select
    reasons.source,
    reasons.quarantine_reason,
    coalesce(quarantined_signatures.quarantined_record_count, 0) as quarantined_record_count
from {{ ref('quarantine_reasons') }} as reasons
left join quarantined_signatures
    on reasons.source = quarantined_signatures.source
    and reasons.quarantine_reason = quarantined_signatures.quarantine_reason
