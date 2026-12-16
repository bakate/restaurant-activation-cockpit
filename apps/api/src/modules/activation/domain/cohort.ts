// The check ADR 0001 asks for, on one cohort: the churn within 6 months of the signature of its
// activated and not-activated restaurants. A rate is null when its group is empty.
export type ThresholdValidation = {
  readonly activatedCount: number;
  readonly activatedChurnedCount: number;
  readonly activatedChurnRate: number | null;
  readonly notActivatedCount: number;
  readonly notActivatedChurnedCount: number;
  readonly notActivatedChurnRate: number | null;
  // Not-activated churn rate minus activated churn rate: the bigger, the better the threshold.
  readonly churnRateGap: number | null;
  // Every activation is final and the 6 months of each restaurant have passed.
  readonly isFinal: boolean;
};

// A monthly cohort of restaurants going live, as dbt computed it: the north star and its check.
export type Cohort = {
  // The first day of the month.
  readonly cohortMonth: string;
  readonly liveRestaurantCount: number;
  readonly activatedCount: number;
  // The activation rate at day 37, final once no restaurant of the cohort is provisional.
  readonly activationRate: number;
  readonly churnedCount: number;
  readonly isProvisional: boolean;
  readonly thresholdValidation: ThresholdValidation;
};

// The latest cohort first: the one a team lead watches.
export const byLatestCohortFirst = (left: Cohort, right: Cohort): number =>
  right.cohortMonth.localeCompare(left.cohortMonth);
