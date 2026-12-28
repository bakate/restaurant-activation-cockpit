import {
  Card,
  Group,
  Progress,
  Stack,
  Text,
  ThemeIcon,
} from "@workspace/ui/core";
import { IconZzz } from "@workspace/ui/icons";
import { type ReactNode, useEffect, useState } from "react";

import { useI18n } from "#src/shared/i18n/i18n.tsx";

// An awake API answers well within this: past it, the visitor is told why they wait.
const wakeUpNoticeDelayMs = 3000;

// Render's free plan takes about a minute to start a sleeping API.
const typicalWakeUpSeconds = 60;

// Seconds since the wait began, ticking once a second.
const useElapsedSeconds = (): number => {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    const startedAt = Date.now();
    const timer = setInterval(
      () => setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, []);

  return elapsedSeconds;
};

// Close to the end, never there: the bar cannot know when the API answers.
const wakeUpProgress = (elapsedSeconds: number): number =>
  95 * (1 - Math.exp((-2 * elapsedSeconds) / typicalWakeUpSeconds));

// What a view shows while the API has not answered: the shape of what comes, and past a few
// seconds, that the demo server is waking up and the page will show up by itself.
export const WaitingForApi = ({
  placeholder,
}: {
  readonly placeholder: ReactNode;
}) => {
  const { t } = useI18n();
  const elapsedSeconds = useElapsedSeconds();
  const isWakingUp = elapsedSeconds * 1000 >= wakeUpNoticeDelayMs;

  return (
    <Stack gap="lg" aria-busy aria-label={t.apiWakeUp.loading}>
      {isWakingUp ? (
        <Card withBorder role="status">
          <Stack gap="sm">
            <Group gap="sm" wrap="nowrap">
              <ThemeIcon variant="light" size="lg" radius="xl">
                <IconZzz size={20} aria-hidden />
              </ThemeIcon>
              <Text fw={600}>{t.apiWakeUp.title}</Text>
            </Group>
            <Text size="sm" c="dimmed">
              {t.apiWakeUp.body}
            </Text>
            <Progress
              value={wakeUpProgress(elapsedSeconds)}
              animated
              size="sm"
              aria-hidden
            />
            <Text size="xs" c="dimmed">
              {t.apiWakeUp.elapsed(elapsedSeconds)}
            </Text>
          </Stack>
        </Card>
      ) : null}
      {placeholder}
    </Stack>
  );
};
