import { describe, expect, it } from "vitest";

import { isCommitmentEndingSoon, urgentCommitmentDays } from "./commitment";

describe("Commitment", () => {
  it.each([
    [0, true],
    [urgentCommitmentDays, true],
    [urgentCommitmentDays + 1, false],
  ])(
    "Given %i days left, when checked, then ending soon is %s",
    (daysLeft, expected) => {
      expect(isCommitmentEndingSoon(daysLeft)).toBe(expected);
    },
  );
});
