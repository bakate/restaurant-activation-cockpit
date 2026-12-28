import { Group, Stack, Text } from "@workspace/ui/core";

import type {
  FollowUpOutcome,
  FollowUpType,
} from "#src/generated/graphql/graphql";
import { useI18n } from "#src/shared/i18n/i18n.tsx";
import { followUpTypeIcons } from "./follow-up-icons";

export type PastFollowUp = {
  readonly id: string;
  readonly type: FollowUpType;
  readonly outcome: FollowUpOutcome;
  readonly note: string;
  readonly followedUpAt: string;
  readonly accountManagerName: string;
};

// Every follow-up of the restaurant, the latest first, colleagues' too: read before calling, so
// nobody repeats a call made yesterday.
export const PastFollowUps = ({
  followUps,
}: {
  readonly followUps: ReadonlyArray<PastFollowUp>;
}) => {
  const { t } = useI18n();

  return (
    <Stack gap={6}>
      <Text size="xs" c="dimmed">
        {t.followUps.history}
      </Text>
      {followUps.length === 0 ? (
        <Text size="sm" c="dimmed">
          {t.followUps.none}
        </Text>
      ) : (
        followUps.map((followUp) => {
          const FollowUpIcon = followUpTypeIcons[followUp.type];

          return (
            <Group key={followUp.id} gap="sm" wrap="nowrap" align="flex-start">
              <FollowUpIcon size={16} aria-hidden />
              <Stack gap={0}>
                <Text size="sm">{t.followUps.summary(followUp)}</Text>
                {followUp.note === "" ? null : (
                  <Text size="sm" c="dimmed">
                    {followUp.note}
                  </Text>
                )}
              </Stack>
            </Group>
          );
        })
      )}
    </Stack>
  );
};
