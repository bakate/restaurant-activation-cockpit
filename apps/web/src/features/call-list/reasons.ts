import {
  type Icon,
  IconAlertCircle,
  IconCalendarOff,
  IconHourglassLow,
  IconPhoneOff,
  IconPhotoOff,
  IconToolsKitchen2,
  IconTrendingDown,
} from "@workspace/ui/icons";

import type { CallListQuery } from "../../generated/graphql/graphql";
import type { Messages } from "../../shared/i18n/fr";
import type { ReasonText } from "../../shared/i18n/reason-facts";

export type CallListReason =
  CallListQuery["callList"][number]["reasons"][number];

type ReasonTypename = CallListReason["__typename"];

// One entry per reason type of the API: a new type fails the build until it has its icon. Most
// explanations repeat their action ("No photos on the profile"): a tooltip is enough. Those that
// quote figures the account manager says on the phone stay in full, and so does dbt's text for a
// reason the cockpit does not know.
const reasonPresentations = {
  BookingPaceBelowTrajectoryReason: {
    icon: IconTrendingDown,
    showsExplanation: true,
  },
  ProvisionalActivationLostReason: {
    icon: IconHourglassLow,
    showsExplanation: true,
  },
  NoWeekendSlotsOpenReason: { icon: IconCalendarOff, showsExplanation: false },
  NoMenuReason: { icon: IconToolsKitchen2, showsExplanation: false },
  NoPhotosReason: { icon: IconPhotoOff, showsExplanation: false },
  NoFollowUpYetReason: { icon: IconPhoneOff, showsExplanation: false },
  OtherReason: { icon: IconAlertCircle, showsExplanation: true },
} as const satisfies Record<
  ReasonTypename,
  { readonly icon: Icon; readonly showsExplanation: boolean }
>;

// Each type has its own facts: the words differ in what they quote, not only in wording.
const reasonTextOf = (reason: CallListReason, t: Messages): ReasonText => {
  switch (reason.__typename) {
    case "BookingPaceBelowTrajectoryReason":
      return t.reasons.bookingPaceBelowTrajectory(reason);
    case "ProvisionalActivationLostReason":
      return t.reasons.provisionalActivationLost(reason);
    case "NoWeekendSlotsOpenReason":
      return t.reasons.noWeekendSlotsOpen;
    case "NoMenuReason":
      return t.reasons.noMenu;
    case "NoPhotosReason":
      return t.reasons.noPhotos;
    case "NoFollowUpYetReason":
      return t.reasons.noFollowUpYet;
    case "OtherReason":
      return { explanation: reason.explanation, action: reason.action };
  }
};

export type ReasonDescription = ReasonText & {
  readonly icon: Icon;
  readonly showsExplanation: boolean;
};

export const describeReason = (
  reason: CallListReason,
  t: Messages,
): ReasonDescription => ({
  ...reasonPresentations[reason.__typename],
  ...reasonTextOf(reason, t),
});
