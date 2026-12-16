// The records of one source quarantined for one reason, as dbt counted them over every record
// received so far: they count in no metric (ADR 0003). Every reason is listed, even at zero.
export type QuarantineCount = {
  readonly source: string;
  readonly quarantineReason: string;
  readonly quarantinedRecordCount: number;
};

// The biggest gap first; reasons quarantining as many records read in a stable order.
export const byMostQuarantinedFirst = (
  left: QuarantineCount,
  right: QuarantineCount,
): number =>
  right.quarantinedRecordCount - left.quarantinedRecordCount ||
  left.source.localeCompare(right.source) ||
  left.quarantineReason.localeCompare(right.quarantineReason);
