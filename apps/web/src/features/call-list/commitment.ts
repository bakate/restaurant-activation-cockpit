// A presentation threshold, not a score: the order of the call list already comes from the API.
export const urgentCommitmentDays = 7;

export const isCommitmentEndingSoon = (daysLeft: number): boolean =>
  daysLeft <= urgentCommitmentDays;
