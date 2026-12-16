import {
  IconAlertCircle,
  IconCalendarOff,
  IconTrendingDown,
} from "@workspace/ui/icons";
import { describe, expect, it } from "vitest";

import { isExplanationShown, reasonIconOf } from "./reasons";

describe("Reasons", () => {
  it.each([
    ["booking_pace_below_trajectory", IconTrendingDown],
    ["no_weekend_slots_open", IconCalendarOff],
  ])(
    "Given the reason %s, when its icon is picked, then it is the reason's own",
    (code, icon) => {
      expect(reasonIconOf(code)).toBe(icon);
    },
  );

  it("Given a reason the cockpit does not know yet, when its icon is picked, then it falls back to a generic one", () => {
    expect(reasonIconOf("a_reason_from_a_later_mart")).toBe(IconAlertCircle);
  });

  it.each([
    ["booking_pace_below_trajectory", true],
    ["no_photos", false],
    ["a_reason_from_a_later_mart", false],
  ])(
    "Given the reason %s, when the card is drawn, then its explanation shown in full is %s",
    (code, expected) => {
      expect(isExplanationShown(code)).toBe(expected);
    },
  );
});
