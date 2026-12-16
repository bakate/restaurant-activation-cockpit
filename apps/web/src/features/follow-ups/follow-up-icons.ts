import {
  type Icon,
  IconCircleCheck,
  IconCircleX,
  IconMail,
  IconPhone,
} from "@workspace/ui/icons";

import type {
  FollowUpOutcome,
  FollowUpType,
} from "../../generated/graphql/graphql";

// The same icon for a follow-up type in the form that records it and in the history that shows it.
export const followUpTypeIcons = {
  CALL: IconPhone,
  EMAIL: IconMail,
} as const satisfies Record<FollowUpType, Icon>;

// The outcome reads the same for a call and an email: the restaurant answered, or it did not.
export const followUpOutcomeIcons = {
  REACHED: IconCircleCheck,
  NOT_REACHED: IconCircleX,
} as const satisfies Record<FollowUpOutcome, Icon>;
