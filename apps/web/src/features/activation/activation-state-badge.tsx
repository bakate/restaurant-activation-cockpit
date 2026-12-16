import { Badge, Group, Tooltip } from "@workspace/ui/core";
import {
  type Icon,
  IconCircleCheck,
  IconCircleDashed,
  IconDoorExit,
  IconHourglass,
} from "@workspace/ui/icons";
import type { Intent } from "@workspace/ui/theme";

import type { ActivationState } from "../../generated/graphql/graphql";

const activationStates = {
  ACTIVATED: { label: "Activated", intent: "success", icon: IconCircleCheck },
  NOT_ACTIVATED: {
    label: "Not activated",
    intent: "muted",
    icon: IconCircleDashed,
  },
} as const satisfies Record<
  ActivationState,
  { readonly label: string; readonly intent: Intent; readonly icon: Icon }
>;

// Until day 37 a late no-show can still change the state: the same mark wherever a state shows.
export const ProvisionalBadge = () => (
  <Tooltip
    label="Provisional: a late no-show can still change it until day 37"
    withArrow
  >
    <Badge
      color="muted"
      variant="outline"
      leftSection={<IconHourglass size={14} aria-hidden />}
    >
      Provisional
    </Badge>
  </Tooltip>
);

// Churned is a step of the lifecycle, not an activation state: a churned restaurant keeps the
// state it reached, and shows both.
export const ActivationStateBadge = ({
  activationState,
  isActivationProvisional,
  isChurned,
}: {
  readonly activationState: ActivationState;
  readonly isActivationProvisional: boolean;
  readonly isChurned: boolean;
}) => {
  const { label, intent, icon: StateIcon } = activationStates[activationState];

  return (
    <Group gap={6} wrap="nowrap">
      <Badge color={intent} leftSection={<StateIcon size={14} aria-hidden />}>
        {label}
      </Badge>
      {isActivationProvisional ? <ProvisionalBadge /> : null}
      {isChurned ? (
        <Badge
          color="danger"
          leftSection={<IconDoorExit size={14} aria-hidden />}
        >
          Churned
        </Badge>
      ) : null}
    </Group>
  );
};
