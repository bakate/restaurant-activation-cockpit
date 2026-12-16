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

// The reasons of the activation_score_reason_catalog mart (dbt_project.yml).
const reasonIcons = {
  booking_pace_below_trajectory: IconTrendingDown,
  provisional_activation_lost: IconHourglassLow,
  no_weekend_slots_open: IconCalendarOff,
  no_menu: IconToolsKitchen2,
  no_photos: IconPhotoOff,
  no_follow_up_yet: IconPhoneOff,
} as const satisfies Record<string, Icon>;

type KnownReason = keyof typeof reasonIcons;

const isKnownReason = (code: string): code is KnownReason =>
  Object.hasOwn(reasonIcons, code);

// A reason code is a string in the API: a new reason shows before the cockpit learns its icon.
export const reasonIconOf = (code: string): Icon =>
  isKnownReason(code) ? reasonIcons[code] : IconAlertCircle;

// Most explanations repeat their action ("No photos on the profile"): a tooltip is enough. These
// quote numbers the account manager says on the phone, so they stay in full on the card.
const reasonsWithFiguresInTheirExplanation: ReadonlySet<string> =
  new Set<KnownReason>(["booking_pace_below_trajectory"]);

export const isExplanationShown = (code: string): boolean =>
  reasonsWithFiguresInTheirExplanation.has(code);
