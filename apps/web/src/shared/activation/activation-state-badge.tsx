import { Badge, Group, Tooltip } from "@workspace/ui/core";
import {
  type Icon,
  IconCircleCheck,
  IconCircleDashed,
  IconDoorExit,
  IconHourglass,
} from "@workspace/ui/icons";
import type { Intent } from "@workspace/ui/theme";

import type { ActivationState } from "#src/generated/graphql/graphql";
import { useI18n } from "#src/shared/i18n/i18n.tsx";

const activationStates = {
  ACTIVATED: { intent: "success", icon: IconCircleCheck },
  NOT_ACTIVATED: { intent: "muted", icon: IconCircleDashed },
} as const satisfies Record<
  ActivationState,
  { readonly intent: Intent; readonly icon: Icon }
>;

// Until day 37 a late no-show can still change the state: the same mark wherever a state shows.
export const ProvisionalBadge = () => {
  const { t } = useI18n();

  return (
    <Tooltip label={t.activation.provisionalHint} withArrow>
      <Badge
        color="muted"
        variant="outline"
        leftSection={<IconHourglass size={14} aria-hidden />}
      >
        {t.activation.provisional}
      </Badge>
    </Tooltip>
  );
};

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
  const { t } = useI18n();
  const { intent, icon: StateIcon } = activationStates[activationState];

  return (
    <Group gap={6} wrap="nowrap">
      <Badge color={intent} leftSection={<StateIcon size={14} aria-hidden />}>
        {t.activation.states[activationState]}
      </Badge>
      {isActivationProvisional ? <ProvisionalBadge /> : null}
      {isChurned ? (
        <Badge
          color="danger"
          leftSection={<IconDoorExit size={14} aria-hidden />}
        >
          {t.activation.churned}
        </Badge>
      ) : null}
    </Group>
  );
};
